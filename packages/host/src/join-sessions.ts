import { randomBytes } from "node:crypto";
import { Unavailable } from "@cells/application";

export type LocalIdentity = { did: string; handle: string };
export type VerifyCredentials = (identifier: string, password: string) => Promise<LocalIdentity>;

type PendingConnection = {
  expiresAt: number;
  bind(identity: LocalIdentity): void;
  review?: { token: string; identity: LocalIdentity };
};

const token = () => randomBytes(32).toString("base64url");

export function createJoinSessions(verifyCredentials: VerifyCredentials, now: () => Date) {
  const pending = new Map<string, PendingConnection>();

  function waiting(challenge: string) {
    const connection = pending.get(challenge);
    if (!connection || connection.expiresAt <= now().getTime()) {
      pending.delete(challenge);
      throw new Unavailable();
    }
    return connection;
  }

  function review(challenge: string, { did, handle }: LocalIdentity) {
    const pending = waiting(challenge);
    const review = token();
    pending.review = { token: review, identity: { did, handle } };
    return { did, handle, review };
  }

  return {
    connection(origin: () => string) {
      let challenge: string | undefined;
      let principal: LocalIdentity | undefined;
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
