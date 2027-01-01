import { createHash, randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { decideSystemInvitation, invitationStatus, invitationStream, invitationStreamPrefix, readSystemInvitation, requirePendingSystemInvitation } from "./invitation.js";
import { Unavailable } from "./organization.js";
import type { StreamStore } from "./store.js";

export type SystemInvitationEmailStatus = "Sent" | "Failed" | "Unknown";
export interface SystemInvitationEmails {
  read(id: string, issue: number): Promise<SystemInvitationEmailStatus | undefined>;
  record(id: string, issue: number, status: SystemInvitationEmailStatus): Promise<void>;
}

export type SystemInvitationMessage = { email: string; subject: string; text: string };
export interface SystemInvitationSummary {
  id: string;
  email: string;
  status: ReturnType<typeof invitationStatus>;
  expiresAt: string;
  emailStatus: SystemInvitationEmailStatus;
}

export type IdentityOptions = {
  store: StreamStore;
  emails: SystemInvitationEmails;
  operatorDid: string | undefined;
  now: () => Date;
  origin: () => string;
  submit: (message: SystemInvitationMessage) => Promise<SystemInvitationEmailStatus>;
};

export type VerifiedPrincipal = { did: string };
export type Account = { id: string; did: string };
export type AccountCreated = { type: "AccountCreated"; data: Account };
export type Identity = ReturnType<typeof createIdentity>;

const accountWrites = new WeakMap<StreamStore, Promise<Account>>();
const accountStream = (did: string) => `Account-${did}`;
const verifierFor = (secret: string) => createHash("sha256").update(secret).digest("hex");

export class SystemInvitationDeliveryUnknown extends Error {
  constructor() { super("System invitation email outcome is unknown"); }
}

export function createIdentity(options: IdentityOptions) {
  const { store, emails, now, origin, submit } = options;
  const isSystemOperator = (did?: string) => Boolean(options.operatorDid && did === options.operatorDid);

  async function summarize(stream: string): Promise<SystemInvitationSummary> {
    const { events } = await store.read(stream);
    const invitation = readSystemInvitation(events);
    if (!invitation) throw new Unavailable();
    const { id, email, issue, expiresAt } = invitation;
    return {
      id,
      email,
      status: invitationStatus(invitation, now()),
      expiresAt: expiresAt.toISOString(),
      emailStatus: await emails.read(id, issue) ?? "Unknown",
    };
  }

  function linkIssue(link: string) {
    const url = URL.parse(link);
    const id = url?.pathname.match(/^\/join\/([^/]+)$/)?.[1];
    if (!url || url.origin !== origin() || url.username || url.password || url.search ||
        !id || !/^#[A-Za-z0-9_-]{43}$/.test(url.hash)) throw new Unavailable();
    return { stream: streamFor(id), verifier: verifierFor(url.hash.slice(1)) };
  }

  function streamFor(id: string) {
    if (!z.uuid().safeParse(id).success) throw new Unavailable();
    return invitationStream(id);
  }

  async function deliverSystemInvitation(id: string, email: string, issue: number, secret: string) {
    const link = `${origin()}/join/${id}#${secret}`;
    const emailStatus = await submit({
      email,
      subject: "Your System invitation to join Cells",
      text: `You have been invited to join Cells.\n\n${link}\n\nThis link is personal. Do not forward it.`,
    }).catch(() => "Unknown" as const);
    await emails.record(id, issue, emailStatus).catch(() => { throw new SystemInvitationDeliveryUnknown(); });
    if (emailStatus === "Unknown") throw new SystemInvitationDeliveryUnknown();
    return summarize(invitationStream(id));
  }

  async function findAccount(verifiedDid: string): Promise<Account | undefined> {
    const { events } = await store.read(accountStream(verifiedDid));
    const created = events.find(event => event.type === "AccountCreated");
    if (created) return created.data;
    for (const stream of await store.listStreams(invitationStreamPrefix)) {
      const account = readSystemInvitation((await store.read(stream)).events)?.account;
      if (account?.did === verifiedDid) return account;
    }
  }

  // Invitation acceptance and operator sign-in can both create an Account.
  async function writeAccount(write: () => Promise<Account>): Promise<Account> {
    const previous = accountWrites.get(store);
    const current = previous ? previous.then(write, write) : write();
    accountWrites.set(store, current);
    try {
      return await current;
    } finally {
      if (accountWrites.get(store) === current) accountWrites.delete(store);
    }
  }

  async function createAccount(verifiedDid: string): Promise<Account> {
    if (!isSystemOperator(verifiedDid)) throw new Unavailable();
    const account = { id: randomUUID(), did: verifiedDid };
    try {
      await store.append(accountStream(verifiedDid), 0n, { type: "AccountCreated", data: account });
      return account;
    } catch (error) {
      const recorded = await findAccount(verifiedDid);
      if (recorded) return recorded;
      throw error;
    }
  }

  return {
    isSystemOperator,
    findAccount,
    async signIn(verifiedDid: string): Promise<Account> {
      return writeAccount(async () => await findAccount(verifiedDid) ?? createAccount(verifiedDid));
    },
    async inspectSystemInvitation(link: string) {
      const { stream, verifier } = linkIssue(link);
      const { events } = await store.read(stream);
      const { email } = requirePendingSystemInvitation(readSystemInvitation(events), verifier, now());
      return { email };
    },
    async acceptSystemInvitation(link: string, verifiedDid: string): Promise<Account> {
      const { stream, verifier } = linkIssue(link);
      return writeAccount(async () => {
        const { events, version } = await store.read(stream);
        if (await findAccount(verifiedDid)) throw new Unavailable();
        const account = { id: randomUUID(), did: verifiedDid };
        const event = decideSystemInvitation(readSystemInvitation(events), { type: "AcceptSystemInvitation", verifier, acceptedAt: now(), account });
        await store.append(stream, version, event);
        return account;
      });
    },
    forPrincipal(principal?: VerifiedPrincipal) {
      const did = principal?.did;
      function requireSystemOperator() {
        if (!isSystemOperator(did)) throw new Unavailable();
      }

      return {
        async createSystemInvitation(email: string): Promise<SystemInvitationSummary> {
          requireSystemOperator();
          if (!z.email().max(254).safeParse(email).success) throw new Unavailable();
          const id = randomUUID();
          const issue = 1;
          const secret = randomBytes(32).toString("base64url");
          const verifier = verifierFor(secret);
          const stream = invitationStream(id);
          const { events, version } = await store.read(stream);
          const event = decideSystemInvitation(readSystemInvitation(events), { type: "CreateSystemInvitation", id, email, issue, issuedAt: now().toISOString(), verifier });
          await store.append(stream, version, event);
          return deliverSystemInvitation(id, email, issue, secret);
        },
        async reissueSystemInvitation(id: string): Promise<SystemInvitationSummary> {
          requireSystemOperator();
          const stream = streamFor(id);
          const { events, version } = await store.read(stream);
          const invitation = readSystemInvitation(events);
          if (!invitation) throw new Unavailable();
          const secret = randomBytes(32).toString("base64url");
          const event = decideSystemInvitation(invitation, {
            type: "ReissueSystemInvitation", issuedAt: now().toISOString(), verifier: verifierFor(secret),
          });
          await store.append(stream, version, event);
          return deliverSystemInvitation(id, invitation.email, event.data.issue, secret);
        },
        async revokeSystemInvitation(id: string): Promise<SystemInvitationSummary> {
          requireSystemOperator();
          const stream = streamFor(id);
          const { events, version } = await store.read(stream);
          const event = decideSystemInvitation(readSystemInvitation(events), { type: "RevokeSystemInvitation", revokedAt: now() });
          await store.append(stream, version, event);
          return summarize(stream);
        },
        async listSystemInvitations(): Promise<SystemInvitationSummary[]> {
          requireSystemOperator();
          return Promise.all((await store.listStreams(invitationStreamPrefix)).map(summarize));
        },
        async getSystemInvitation(id: string): Promise<SystemInvitationSummary> {
          requireSystemOperator();
          return summarize(streamFor(id));
        },
      };
    },
  };
}
