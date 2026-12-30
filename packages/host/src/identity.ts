import { Unavailable, type Identity, type IdentityOptions } from "@cells/application";
import { z } from "zod";
import type { LocalIdentity, VerifyCredentials } from "./join-sessions.js";

const pds = "http://127.0.0.1:2583";
const inbox = "http://127.0.0.1:8025/api/v1/send";
const session = z.object({ did: z.string().regex(/^did:[a-z0-9]+:\S+$/), handle: z.string().min(1) });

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
  provision = provisionLocalIdentity, verify = verifyLocalCredentials,
}: { provision?: ProvisionIdentity; verify?: VerifyCredentials } = {}) {
  async function inspectInvitation(link: string) {
    const { email, id } = await identity.inspectInvitation(link);
    const local = email.split(/[+@]/, 1)[0]!.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 24).replace(/^-+|-+$/g, "");
    return { email, handle: `${local || "member"}-${id.slice(0, 8)}.test` };
  }

  return {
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
      const { did, handle } = await verify(email, password);
      const account = await identity.findAccount(did);
      if (!account) throw new Unavailable();
      return { ...account, handle, organizations: [] as [] };
    },
    async verifyConnection(identifier: string, password: string) {
      const principal = await verify(identifier, password);
      if (!identity.isAdministrator(principal.did) && !await identity.findAccount(principal.did)) throw new Unavailable();
      return principal;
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
