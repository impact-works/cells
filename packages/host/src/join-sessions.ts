import { randomBytes } from "node:crypto";
import { Unavailable, type Identity } from "@cells/application";
import type { BrowserBinding, JoinPrincipal } from "@cells/http";
import type { AssistantAccess } from "./assistant-access.js";
import { withProof } from "./personal-proof.js";

export type LocalIdentity = { did: string; handle: string };
export type VerifyCredentials = (identifier: string, password: string) => Promise<LocalIdentity>;

type PendingConnection = {
  browser: BrowserBinding;
  expiresAt: number;
  review?: { token: string; identity: JoinPrincipal };
};

export function createJoinSessions(
  verifyCredentials: (identifier: string, password: string) => Promise<JoinPrincipal>,
  now: () => Date,
  access?: AssistantAccess,
  identity?: Identity,
) {
  const pending = new Map<string, PendingConnection>();
  const lifetime = 10 * 60 * 1000;

  function checked(challenge: string, browser?: BrowserBinding) {
    if (!access || !identity || !browser?.current()) throw new Unavailable();
    const client = access.clientName(challenge);
    const time = now().getTime();
    for (const [key, item] of pending) {
      if (item.expiresAt <= time) pending.delete(key);
    }
    let connection = pending.get(challenge);
    if (connection && connection.browser.key !== browser.key) throw new Unavailable();
    if (!connection) {
      connection = { browser, expiresAt: time + lifetime };
      pending.set(challenge, connection);
    }
    return { access, identity, client, connection };
  }

  function review(challenge: string, principal: JoinPrincipal, browser?: BrowserBinding) {
    const { client, connection } = checked(challenge, browser);
    if (browser?.did && browser.did !== principal.did) throw new Unavailable();
    const token = randomBytes(32).toString("base64url");
    connection.review = { token, identity: principal };
    return "email" in principal ? { email: principal.email, client, review: token }
      : { did: principal.did, handle: principal.handle, client, review: token };
  }

  async function approve(challenge: string, principal: JoinPrincipal, browser?: BrowserBinding) {
    const { access, identity } = checked(challenge, browser);
    if (browser?.did && browser.did !== principal.did) throw new Unavailable();
    const account = await identity.signIn(principal.did);
    checked(challenge, browser);
    const location = access.finish(challenge, withProof({ ...principal, id: account.id }, principal));
    pending.delete(challenge);
    return location;
  }

  return {
    enabled: Boolean(access && identity),
    clientName: (challenge: string, browser: BrowserBinding) => checked(challenge, browser).client,
    list(account: string) {
      if (!access) throw new Unavailable();
      return access.list(account);
    },
    disconnect(account: string, id: string) {
      if (!access) throw new Unavailable();
      access.disconnect(account, id);
    },
    async verify(challenge: string, identifier: string, password: string, browser?: BrowserBinding) {
      checked(challenge, browser);
      return review(challenge, await verifyCredentials(identifier, password), browser);
    },
    review,
    approve,
    async confirm(challenge: string, token: string, browser?: BrowserBinding) {
      const { connection } = checked(challenge, browser);
      if (connection.review?.token !== token) throw new Unavailable();
      const principal = connection.review.identity;
      delete connection.review;
      return approve(challenge, principal, browser);
    },
    cancel(challenge: string, browser: BrowserBinding) {
      const { access } = checked(challenge, browser);
      const location = access.finish(challenge);
      pending.delete(challenge);
      return location;
    },
  };
}
