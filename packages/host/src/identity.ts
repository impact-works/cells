import { pds, inbox } from "./local.js";
import { withProof } from "./personal-proof.js";
import { localProof } from "./provision.js";
import { randomBytes, randomUUID } from "node:crypto";
import { Unavailable, type Identity, type IdentityOptions } from "@cells/application";
import type { ExistingIdentityAttempts, IdentityPurpose, JoinPrincipal } from "@cells/http";
import { z } from "zod";
import type { LocalIdentity, VerifyCredentials } from "./join-sessions.js";

const session = z.object({ did: z.string().regex(/^did:[a-z0-9]+:\S+$/), handle: z.string().min(1) });
const atHandle = z.string().max(253).regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/i);
const emailAddress = z.email().max(254);
const attemptLifetime = 10 * 60 * 1000;

export interface ExistingOAuth {
  start(handle?: string): Promise<{ url: URL; state: string; issuer: string; did?: string }>;
  complete(params: URLSearchParams): Promise<LocalIdentity>;
}

type PendingIdentity = {
  purpose: IdentityPurpose;
  expiresAt: number;
  authorization?: { state: string; issuer: string; did?: string };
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
  return data.accessJwt ? withProof(principal, localProof(data.accessJwt)) : principal;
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
    const account = await identity.findAccount(principal.did);
    if (!account) throw new Unavailable();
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
    oauth: Boolean(oauth),
    async start(token, purpose, { handle, password }) {
      if (handle !== undefined && !atHandle.safeParse(handle).success) throw new Unavailable();
      if (purpose.kind === "join") await inspectSystemInvitation(purpose.link);
      for (const [key, attempt] of attempts) {
        if (attempt.expiresAt <= now().getTime()) attempts.delete(key);
      }
      const attempt: PendingIdentity = { purpose, expiresAt: now().getTime() + attemptLifetime };
      if (oauth) {
        if (password !== undefined) throw new Unavailable();
        const { url, state, issuer, did } = await oauth.start(handle);
        attempt.authorization = { state, issuer, did };
        attempts.set(token, attempt);
        return url;
      }
      if (!handle?.toLowerCase().endsWith(".test") || !password) throw new Unavailable();
      const verified = await verify(handle, password);
      attempt.review = withProof({ ...verified, kind: purpose.kind, review: randomUUID() }, verified);
      attempts.set(token, attempt);
    },
    async callback(token, params) {
      const attempt = waiting(token);
      const authorization = attempt.authorization;
      if (!oauth || !authorization
        || params.getAll("state").length !== 1 || params.get("state") !== authorization.state
        || params.getAll("iss").length !== 1 || params.get("iss") !== authorization.issuer) throw new Unavailable();
      delete attempt.authorization;
      const principal = session.parse(await oauth.complete(params));
      if (authorization.did && authorization.did !== principal.did) throw new Unavailable();
      const kind = attempt.purpose.kind;
      const needsInvitation = kind === "return" && !await identity.findAccount(principal.did);
      waiting(token).review = { ...principal, kind: needsInvitation ? "not-joined" : kind, review: randomUUID() };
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
        case "connection": return { kind: "connection", principal: await connectionPrincipal(principal), challenge: purpose.challenge };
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
    async verifyConnection(identifier: string, password: string) {
      const verified = await verify(identifier, password);
      const { did, handle } = verified;
      return connectionPrincipal(withProof(emailAddress.safeParse(identifier).success ? { did, email: identifier } : { did, handle }, verified));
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
