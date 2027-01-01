import { pds, inbox } from "./local.js";
import { withProof } from "./personal-proof.js";
import { localProof } from "./provision.js";
import { randomBytes, randomUUID } from "node:crypto";
import { Unavailable, type Identity, type IdentityOptions } from "@cells/application";
import type { BrowserBinding, ExistingIdentityAttempts, IdentityPurpose, JoinPrincipal } from "@cells/http";
import { decodeJwt } from "jose";
import { z } from "zod";
import type { LocalIdentity, VerifyCredentials } from "./join-sessions.js";

const session = z.object({ did: z.string().regex(/^did:[a-z0-9]+:\S+$/), handle: z.string().min(1) });
const atHandle = z.string().max(253).regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/i);
const emailAddress = z.email().max(254);
const attemptLifetime = 10 * 60 * 1000;

export interface ExistingOAuth {
  start(handle: string): Promise<{ url: URL; state: string; issuer: string; did: string }>;
  complete(params: URLSearchParams): Promise<LocalIdentity>;
}

type PendingIdentity = {
  purpose: IdentityPurpose;
  browser?: BrowserBinding;
  expiresAt: number;
  authorization?: { state: string; issuer: string; did: string };
  review?: ReturnType<ExistingIdentityAttempts["review"]>;
};

function post(url: string, body: object) {
  return fetch(url, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    redirect: "error", signal: AbortSignal.timeout(5_000),
  });
}

async function localIdentity(method: "createSession" | "createAccount", payload: object): Promise<LocalIdentity> {
  const response = await post(`${pds}/xrpc/com.atproto.server.${method}`, payload);
  if (!response.ok) {
    await response.body?.cancel();
    if (response.status >= 500 || response.status === 408) throw new Error("Local PDS request failed");
    throw new Unavailable();
  }
  const data = await response.json();
  const principal = session.parse(data);
  if (typeof data.accessJwt !== "string") return principal;
  try {
    // The local provider verified the credentials. The expiry only limits reuse of its proof.
    const { exp } = decodeJwt(data.accessJwt);
    if (exp !== undefined) return withProof(principal, localProof(data.accessJwt), exp * 1000);
  } catch { /* Identity is still verified if the response lacks usable proof. */ }
  return principal;
}

export const verifyLocalCredentials: VerifyCredentials = (identifier, password) =>
  localIdentity("createSession", { identifier, password });

type ProvisionIdentity = (credentials: { email: string; handle: string; password: string }) => Promise<LocalIdentity>;
const provisionLocalIdentity: ProvisionIdentity = (credentials) => localIdentity("createAccount", credentials);

export function createJoinAccounts(identity: Identity, {
  provision = provisionLocalIdentity, verify = verifyLocalCredentials, now = () => new Date(), oauth,
}: { provision?: ProvisionIdentity; verify?: VerifyCredentials; now?: () => Date; oauth?: ExistingOAuth } = {}) {
  const { inspectSystemInvitation } = identity;

  async function returnToAccount<Principal extends JoinPrincipal>(principal: Principal) {
    const account = await identity.signIn(principal.did);
    return withProof({ ...principal, id: account.id, organizations: [] as [] }, principal);
  }

  async function connectionPrincipal<Principal extends JoinPrincipal>(principal: Principal) {
    if (!identity.isSystemOperator(principal.did) && !await identity.findAccount(principal.did)) throw new Unavailable();
    return principal;
  }

  const attempts = new Map<string, PendingIdentity>();
  function waiting(token: string) {
    const attempt = attempts.get(token);
    if (!attempt || attempt.expiresAt <= now().getTime()) {
      attempts.delete(token);
      throw new Unavailable();
    }
    return attempt;
  }
  function consume(token: string, review: string) {
    const attempt = waiting(token);
    if (attempt.review?.review !== review) throw new Unavailable();
    attempts.delete(token);
    return { purpose: attempt.purpose, principal: withProof({ handle: attempt.review.handle, did: attempt.review.did }, attempt.review) };
  }

  const existing: ExistingIdentityAttempts = {
    async start(token, purpose, { handle }, browser) {
      if (!oauth || !atHandle.safeParse(handle).success) throw new Unavailable();
      if (purpose.kind === "join") await inspectSystemInvitation(purpose.link);
      for (const [key, attempt] of attempts) {
        if (attempt.expiresAt <= now().getTime()) attempts.delete(key);
      }
      const expiresAt = now().getTime() + attemptLifetime;
      const { url, state, issuer, did } = await oauth.start(handle);
      attempts.set(token, { purpose, browser, expiresAt, authorization: { state, issuer, did } });
      return url;
    },
    async callback(token, params) {
      const attempt = waiting(token);
      const authorization = attempt.authorization;
      if (!oauth || !authorization || params.has("error") || params.getAll("code").length !== 1
        || params.getAll("state").length !== 1 || params.get("state") !== authorization.state
        || params.getAll("iss").length !== 1 || params.get("iss") !== authorization.issuer) throw new Unavailable();
      delete attempt.authorization;
      const verified = await oauth.complete(params);
      const principal = session.parse(verified);
      if (authorization.did !== principal.did) throw new Unavailable();
      const kind = attempt.purpose.kind;
      const needsInvitation = (kind === "return" || kind === "connection") && !identity.isSystemOperator(principal.did) && !await identity.findAccount(principal.did);
      waiting(token).review = withProof({ ...principal, kind: needsInvitation ? "not-joined" : kind, review: randomUUID() }, verified);
    },
    authorization(token) {
      const { purpose, browser } = waiting(token);
      return { purpose, browser };
    },
    review(token) {
      const { review } = waiting(token);
      if (!review) throw new Unavailable();
      return { ...review };
    },
    cancel(token, review) { consume(token, review); },
    async confirm(token, review) {
      const { purpose, principal } = consume(token, review);
      switch (purpose.kind) {
        case "join": {
          const account = await identity.acceptSystemInvitation(purpose.link, principal.did);
          return { kind: "join", challenge: purpose.challenge, account: withProof({ ...account, handle: principal.handle, organizations: [] as [] }, principal) };
        }
        case "return": return { kind: "return", account: await returnToAccount(principal) };
        case "connection": return { kind: "connection", principal, challenge: purpose.challenge };
      }
    },
  };

  return {
    existing,
    inspectSystemInvitation,
    async acceptSystemInvitation(link: string, password: string) {
      const { email } = await inspectSystemInvitation(link);
      const handle = `${randomBytes(9).toString("hex")}.test`;
      const provisioned = await provision({ email, handle, password });
      if (provisioned.handle !== handle) throw new Unavailable();
      const { did } = provisioned;
      const account = await identity.acceptSystemInvitation(link, did);
      return withProof({ ...account, email, organizations: [] as [] }, provisioned);
    },
    async signIn(email: string, password: string) {
      if (!emailAddress.safeParse(email).success) throw new Unavailable();
      const verified = await verify(email, password);
      return returnToAccount(withProof({ did: verified.did, email }, verified));
    },
    async verifyConnection(email: string, password: string) {
      if (!emailAddress.safeParse(email).success) throw new Unavailable();
      const verified = await verify(email, password);
      return connectionPrincipal(withProof({ did: verified.did, email }, verified));
    },
  };
}

export const submitToLocalInbox: IdentityOptions["submit"] = async ({ email, subject, text }) => {
  const response = await post(inbox, {
    From: { Email: "cells@example.test" }, To: [{ Email: email }], Subject: subject, Text: text,
  });
  await response.body?.cancel();
  if (response.ok) return "Sent";
  if (response.status >= 400 && response.status < 500 && response.status !== 408) return "Failed";
  return "Unknown";
};
