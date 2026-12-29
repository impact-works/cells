import { createHash, randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { decideInvitation, invitationStream, invitationStreamPrefix, readInvitation } from "./invitation.js";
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
  status: "Pending" | "Expired";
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
export type Identity = ReturnType<typeof createIdentity>;

export class InvitationDeliveryUnknown extends Error {
  constructor() { super("Invitation email outcome is unknown"); }
}

export function createIdentity({ store, emails, administratorDid, now, origin, submit }: IdentityOptions) {
  async function summarize(stream: string): Promise<InvitationSummary> {
    const { events } = await store.read(stream);
    const invitation = readInvitation(events);
    if (!invitation) throw new Unavailable();
    const { id, email, issuedAt, issue } = invitation;
    const expiresAt = new Date(Date.parse(issuedAt) + 7 * 24 * 60 * 60 * 1000);
    return {
      id,
      email,
      status: now() >= expiresAt ? "Expired" : "Pending",
      expiresAt: expiresAt.toISOString(),
      emailStatus: await emails.read(id, issue) ?? "Unknown",
    };
  }

  return {
    forPrincipal(principal?: VerifiedPrincipal) {
      const did = principal?.did;
      function requireAdministrator() {
        if (!administratorDid || did !== administratorDid) throw new Unavailable();
      }

      return {
        async createInvitation(email: string): Promise<InvitationSummary> {
          requireAdministrator();
          if (!z.email().max(254).safeParse(email).success) throw new Unavailable();
          const id = randomUUID();
          const issue = 1;
          const secret = randomBytes(32).toString("base64url");
          const verifier = createHash("sha256").update(secret).digest("hex");
          const stream = invitationStream(id);
          const { events, version } = await store.read(stream);
          const event = decideInvitation(events, { type: "CreateInvitation", id, email, issue, issuedAt: now().toISOString(), verifier });
          const link = `${origin()}/join/${id}#${secret}`;
          await store.append(stream, version, event);

          const emailStatus = await submit({
            email,
            subject: "Your Invitation to join Cells",
            text: `You have been invited to join Cells.\n\n${link}\n\nThis link is personal. Do not forward it.`,
          }).catch(() => "Unknown" as const);
          await emails.record(id, issue, emailStatus).catch(() => { throw new InvitationDeliveryUnknown(); });
          if (emailStatus === "Unknown") throw new InvitationDeliveryUnknown();
          return summarize(stream);
        },
        async listInvitations(): Promise<InvitationSummary[]> {
          requireAdministrator();
          return Promise.all((await store.listStreams(invitationStreamPrefix)).map(summarize));
        },
        async getInvitation(id: string): Promise<InvitationSummary> {
          requireAdministrator();
          if (!z.uuid().safeParse(id).success) throw new Unavailable();
          return summarize(invitationStream(id));
        },
      };
    },
  };
}
