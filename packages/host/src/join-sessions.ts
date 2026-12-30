import { withProof } from "./personal-proof.js";
import { randomBytes } from "node:crypto";
import { Unavailable } from "@cells/application";
import type { JoinPrincipal } from "@cells/http";

export type LocalIdentity = { did: string; handle: string };
export type VerifyCredentials = (identifier: string, password: string) => Promise<LocalIdentity>;

type PendingConnection = {
  expiresAt: number;
  bind(identity: JoinPrincipal): void;
  review?: { token: string; identity: JoinPrincipal };
};

const token = () => randomBytes(32).toString("base64url");

export function createJoinSessions(verifyCredentials: (identifier: string, password: string) => Promise<JoinPrincipal>, now: () => Date) {
  const pending = new Map<string, PendingConnection>();

  function waiting(challenge: string) {
    const connection = pending.get(challenge);
    if (!connection || connection.expiresAt <= now().getTime()) {
      pending.delete(challenge);
      throw new Unavailable();
    }
    return connection;
  }

  function review(challenge: string, identity: JoinPrincipal) {
    const pending = waiting(challenge);
    const review = token();
    const { did } = identity;
    if ("email" in identity) {
      const { email } = identity;
      pending.review = { token: review, identity: withProof({ did, email }, identity) };
      return { email, review };
    }
    const { handle } = identity;
    pending.review = { token: review, identity: withProof({ did, handle }, identity) };
    return { did, handle, review };
  }

  return {
    connection(origin: () => string) {
      let challenge: string | undefined;
      let principal: JoinPrincipal | undefined;
      let closed = false;
      function clear() {
        if (challenge) pending.delete(challenge);
        challenge = undefined;
      }
      return {
        startSignIn(path: "/connect" | "/connect/join" = "/connect") {
          if (closed || principal) throw new Unavailable();
          clear();
          challenge = token();
          pending.set(challenge, {
            expiresAt: now().getTime() + 10 * 60 * 1000,
            bind(identity) { principal = identity; clear(); },
          });
          return `${origin()}${path}#${challenge}`;
        },
        principal: () => principal,
        signOut() { clear(); principal = undefined; },
        close() { closed = true; clear(); principal = undefined; },
      };
    },
    async verify(challenge: string, identifier: string, password: string) {
      waiting(challenge);
      return review(challenge, await verifyCredentials(identifier, password));
    },
    review,
    confirm(challenge: string, review: string) {
      const connection = waiting(challenge);
      if (connection.review?.token !== review) throw new Unavailable();
      connection.bind(connection.review.identity);
    },
  };
}
