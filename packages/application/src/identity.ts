import { createHash, randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { decideInvitation, invitationStatus, invitationStream, invitationStreamPrefix, readInvitation, requirePendingInvitation } from "./invitation.js";
import { Unavailable } from "./organization.js";
import type { StreamStore } from "./store.js";

export type InvitationEmailStatus = "Sent" | "Failed" | "Unknown";
export interface InvitationEmails {
  read(id: string, issue: number): Promise<InvitationEmailStatus | undefined>;
  record(id: string, issue: number, status: InvitationEmailStatus): Promise<void>;
}

export type InvitationMessage = { email: string; subject: string; text: string };
export interface InvitationSummary {
  id: string;
  email: string;
  status: ReturnType<typeof invitationStatus>;
  expiresAt: string;
  emailStatus: InvitationEmailStatus;
}

export type IdentityOptions = {
  store: StreamStore;
  emails: InvitationEmails;
  administratorDid: string | undefined;
  now: () => Date;
  origin: () => string;
  submit: (message: InvitationMessage) => Promise<InvitationEmailStatus>;
};

export type VerifiedPrincipal = { did: string };
export type Account = { id: string; did: string };
export type Identity = ReturnType<typeof createIdentity>;

const acceptances = new WeakMap<StreamStore, Promise<Account>>();
const verifierFor = (secret: string) => createHash("sha256").update(secret).digest("hex");

export class InvitationDeliveryUnknown extends Error {
  constructor() { super("Invitation email outcome is unknown"); }
}

export function createIdentity({ store, emails, administratorDid, now, origin, submit }: IdentityOptions) {
  const isAdministrator = (did?: string) => Boolean(administratorDid && did === administratorDid);

  async function summarize(stream: string): Promise<InvitationSummary> {
    const { events } = await store.read(stream);
    const invitation = readInvitation(events);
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
        !id || !z.uuid().safeParse(id).success || !/^#[A-Za-z0-9_-]{43}$/.test(url.hash)) throw new Unavailable();
    return { stream: invitationStream(id), verifier: verifierFor(url.hash.slice(1)) };
  }

  function streamFor(id: string) {
    if (!z.uuid().safeParse(id).success) throw new Unavailable();
    return invitationStream(id);
  }

  async function deliverInvitation(id: string, email: string, issue: number, secret: string) {
    const link = `${origin()}/join/${id}#${secret}`;
    const emailStatus = await submit({
      email,
      subject: "Your Invitation to join Cells",
      text: `You have been invited to join Cells.\n\n${link}\n\nThis link is personal. Do not forward it.`,
    }).catch(() => "Unknown" as const);
    await emails.record(id, issue, emailStatus).catch(() => { throw new InvitationDeliveryUnknown(); });
    if (emailStatus === "Unknown") throw new InvitationDeliveryUnknown();
    return summarize(invitationStream(id));
  }

  async function findAccount(verifiedDid: string): Promise<Account | undefined> {
    for (const stream of await store.listStreams(invitationStreamPrefix)) {
      const account = readInvitation((await store.read(stream)).events)?.account;
      if (account?.did === verifiedDid) return account;
    }
  }

  return {
    isAdministrator,
    findAccount,
    async inspectInvitation(link: string) {
      const { stream, verifier } = linkIssue(link);
      const { events } = await store.read(stream);
      const { id, email } = requirePendingInvitation(readInvitation(events), verifier, now());
      return { id, email };
    },
    async acceptInvitation(link: string, verifiedDid: string): Promise<Account> {
      const { stream, verifier } = linkIssue(link);
      const accept = async () => {
        const { events, version } = await store.read(stream);
        if (await findAccount(verifiedDid)) throw new Unavailable();
        const account = { id: randomUUID(), did: verifiedDid };
        const event = decideInvitation(readInvitation(events), { type: "AcceptInvitation", verifier, acceptedAt: now(), account });
        await store.append(stream, version, event);
        return account;
      };
      const previous = acceptances.get(store);
      const current = previous ? previous.then(accept, accept) : accept();
      acceptances.set(store, current);
      try {
        return await current;
      } finally {
        if (acceptances.get(store) === current) acceptances.delete(store);
      }
    },
    forPrincipal(principal?: VerifiedPrincipal) {
      const did = principal?.did;
      function requireAdministrator() {
        if (!isAdministrator(did)) throw new Unavailable();
      }

      return {
        async createInvitation(email: string): Promise<InvitationSummary> {
          requireAdministrator();
          if (!z.email().max(254).safeParse(email).success) throw new Unavailable();
          const id = randomUUID();
          const issue = 1;
          const secret = randomBytes(32).toString("base64url");
          const verifier = verifierFor(secret);
          const stream = invitationStream(id);
          const { events, version } = await store.read(stream);
          const event = decideInvitation(readInvitation(events), { type: "CreateInvitation", id, email, issue, issuedAt: now().toISOString(), verifier });
          await store.append(stream, version, event);
          return deliverInvitation(id, email, issue, secret);
        },
        async reissueInvitation(id: string): Promise<InvitationSummary> {
          requireAdministrator();
          const stream = streamFor(id);
          const { events, version } = await store.read(stream);
          const invitation = readInvitation(events);
          if (!invitation) throw new Unavailable();
          const secret = randomBytes(32).toString("base64url");
          const event = decideInvitation(invitation, {
            type: "ReissueInvitation", issuedAt: now().toISOString(), verifier: verifierFor(secret),
          });
          await store.append(stream, version, event);
          return deliverInvitation(id, invitation.email, event.data.issue, secret);
        },
        async revokeInvitation(id: string): Promise<InvitationSummary> {
          requireAdministrator();
          const stream = streamFor(id);
          const { events, version } = await store.read(stream);
          const event = decideInvitation(readInvitation(events), { type: "RevokeInvitation", revokedAt: now() });
          await store.append(stream, version, event);
          return summarize(stream);
        },
        async listInvitations(): Promise<InvitationSummary[]> {
          requireAdministrator();
          return Promise.all((await store.listStreams(invitationStreamPrefix)).map(summarize));
        },
        async getInvitation(id: string): Promise<InvitationSummary> {
          requireAdministrator();
          return summarize(streamFor(id));
        },
      };
    },
  };
}
