import { randomUUID } from "node:crypto";
import { Unavailable, type Identity, type IdentityOptions } from "@cells/application";
import type { ExistingIdentityAttempts, IdentityPurpose } from "@cells/http";
import { z } from "zod";
import type { LocalIdentity, VerifyCredentials } from "./join-sessions.js";

const pds = "http://127.0.0.1:2583";
const inbox = "http://127.0.0.1:8025/api/v1/send";
const session = z.object({ did: z.string().regex(/^did:[a-z0-9]+:\S+$/), handle: z.string().min(1) });
const atHandle = z.string().max(253).regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/i);
const attemptLifetime = 10 * 60 * 1000;

export interface ExistingOAuth {
  start(handle?: string): Promise<{ url: URL; state: string; issuer: string; did?: string }>;
  complete(params: URLSearchParams): Promise<LocalIdentity>;
}

type PendingIdentity = {
  purpose: IdentityPurpose;
  expiresAt: number;
  authorization?: { state: string; issuer: string; did?: string };
  review?: LocalIdentity & { review: string };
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
  return session.parse(await response.json());
}

export const verifyLocalCredentials: VerifyCredentials = (identifier, password) =>
  localIdentity("createSession", { identifier, password });

type ProvisionIdentity = (credentials: { email: string; handle: string; password: string }) => Promise<LocalIdentity>;
const provisionLocalIdentity: ProvisionIdentity = (credentials) => localIdentity("createAccount", credentials);

export function createJoinAccounts(identity: Identity, {
  provision = provisionLocalIdentity, verify = verifyLocalCredentials, now = () => new Date(), oauth,
}: { provision?: ProvisionIdentity; verify?: VerifyCredentials; now?: () => Date; oauth?: ExistingOAuth } = {}) {
  async function inspectInvitation(link: string) {
    const { email, id } = await identity.inspectInvitation(link);
    const local = email.split(/[+@]/, 1)[0]!.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 9).replace(/^-+|-+$/g, "");
    return { email, handle: `${local || "member"}-${id.slice(0, 8)}.test` };
  }

  async function returnToAccount({ did, handle }: LocalIdentity) {
    const account = await identity.findAccount(did);
    if (!account) throw new Unavailable();
    return { ...account, handle, organizations: [] as [] };
  }

  async function connectionPrincipal(principal: LocalIdentity) {
    if (!identity.isAdministrator(principal.did) && !await identity.findAccount(principal.did)) throw new Unavailable();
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
    return { purpose: attempt.purpose, principal: { handle: attempt.review.handle, did: attempt.review.did } };
  }

  const existing: ExistingIdentityAttempts = {
    oauth: Boolean(oauth),
    async start(token, purpose, { handle, password }) {
      if (handle !== undefined && !atHandle.safeParse(handle).success) throw new Unavailable();
      if (purpose.kind === "join") await identity.inspectInvitation(purpose.link);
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
      attempt.review = { ...await verify(handle, password), review: randomUUID() };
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
      waiting(token).review = { ...principal, review: randomUUID() };
    },
    review(token) {
      const { review, purpose } = waiting(token);
      if (!review) throw new Unavailable();
      return { ...review, kind: purpose.kind };
    },
    cancel(token, review) { consume(token, review); },
    async confirm(token, review) {
      const { purpose, principal } = consume(token, review);
      switch (purpose.kind) {
        case "join": {
          const account = await identity.acceptInvitation(purpose.link, principal.did);
          return { kind: "join", challenge: purpose.challenge, account: { ...account, handle: principal.handle, organizations: [] } };
        }
        case "return": return { kind: "return", account: await returnToAccount(principal) };
        case "connection": return { kind: "connection", principal: await connectionPrincipal(principal), challenge: purpose.challenge };
      }
    },
  };

  return {
    existing,
    inspectInvitation,
    async acceptInvitation(link: string, password: string) {
      const invitation = await inspectInvitation(link);
      const { did, handle } = await provision({ ...invitation, password });
      if (handle !== invitation.handle) throw new Unavailable();
      const account = await identity.acceptInvitation(link, did);
      return { ...account, handle, organizations: [] as [] };
    },
    async signIn(email: string, password: string) {
      if (!z.email().max(254).safeParse(email).success) throw new Unavailable();
      return returnToAccount(await verify(email, password));
    },
    async verifyConnection(identifier: string, password: string) {
      return connectionPrincipal(await verify(identifier, password));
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
