import { timingSafeEqual } from "node:crypto";
import type { Account } from "./identity.js";
import { ConflictingId, Unavailable } from "./organization.js";
import type { CellsEvent } from "./store.js";

type Issue = { issue: number; issuedAt: string; verifier: string };
type Created = Issue & { id: string; email: string };
type CreateInvitation = Created & { type: "CreateInvitation" };
type ReissueInvitation = Omit<Issue, "issue"> & { type: "ReissueInvitation" };
type RevokeInvitation = { type: "RevokeInvitation"; revokedAt: Date };
type AcceptInvitation = { type: "AcceptInvitation"; verifier: string; acceptedAt: Date; account: Account };
export type InvitationEvent = { type: "InvitationCreated"; data: Created }
  | { type: "InvitationReissued"; data: Issue }
  | { type: "InvitationRevoked"; data: { revokedAt: string } }
  | { type: "InvitationAccepted"; data: Account };

export const invitationStreamPrefix = "Invitation-";
export const invitationStream = (id: string) => invitationStreamPrefix + id;

export function readInvitation(events: CellsEvent[]) {
  const created = events.find((event) => event.type === "InvitationCreated")?.data;
  if (!created) return undefined;
  const issue = events.findLast((event) => event.type === "InvitationReissued")?.data ?? created;
  const account = events.find((event) => event.type === "InvitationAccepted")?.data;
  const revoked = events.some((event) => event.type === "InvitationRevoked");
  return { ...created, ...issue, account, revoked, expiresAt: new Date(Date.parse(issue.issuedAt) + 7 * 24 * 60 * 60 * 1000) };
}

type Invitation = ReturnType<typeof readInvitation>;

export function invitationStatus(invitation: NonNullable<Invitation>, now: Date) {
  if (invitation.account) return "Accepted";
  if (invitation.revoked) return "Revoked";
  return now >= invitation.expiresAt ? "Expired" : "Pending";
}

export function requirePendingInvitation(invitation: Invitation, verifier: string, now: Date) {
  if (!invitation || invitationStatus(invitation, now) !== "Pending" ||
      !timingSafeEqual(Buffer.from(invitation.verifier, "hex"), Buffer.from(verifier, "hex"))) throw new Unavailable();
  return invitation;
}

type InvitationCommand = CreateInvitation | ReissueInvitation | RevokeInvitation | AcceptInvitation;

export function decideInvitation(invitation: Invitation, command: ReissueInvitation): Extract<InvitationEvent, { type: "InvitationReissued" }>;
export function decideInvitation(invitation: Invitation, command: InvitationCommand): InvitationEvent;
export function decideInvitation(invitation: Invitation, command: InvitationCommand): InvitationEvent {
  if (command.type === "AcceptInvitation") {
    requirePendingInvitation(invitation, command.verifier, command.acceptedAt);
    return { type: "InvitationAccepted", data: command.account };
  }
  if (command.type === "CreateInvitation") {
    if (invitation) throw new ConflictingId();
    const { type, ...data } = command;
    return { type: "InvitationCreated", data };
  }
  if (!invitation || invitation.account || invitation.revoked) throw new Unavailable();
  if (command.type === "RevokeInvitation") {
    if (invitationStatus(invitation, command.revokedAt) !== "Pending") throw new Unavailable();
    return { type: "InvitationRevoked", data: { revokedAt: command.revokedAt.toISOString() } };
  }
  const { type, ...data } = command;
  return { type: "InvitationReissued", data: { ...data, issue: invitation.issue + 1 } };
}
