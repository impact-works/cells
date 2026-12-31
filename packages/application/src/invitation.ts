import { timingSafeEqual } from "node:crypto";
import type { Account } from "./identity.js";
import { ConflictingId, Unavailable } from "./organization.js";
import type { CellsEvent } from "./store.js";

type Issue = { issue: number; issuedAt: string; verifier: string };
type Created = Issue & { id: string; email: string };
type CreateSystemInvitation = Created & { type: "CreateSystemInvitation" };
type ReissueSystemInvitation = Omit<Issue, "issue"> & { type: "ReissueSystemInvitation" };
type RevokeSystemInvitation = { type: "RevokeSystemInvitation"; revokedAt: Date };
type AcceptSystemInvitation = { type: "AcceptSystemInvitation"; verifier: string; acceptedAt: Date; account: Account };
export type SystemInvitationEvent = { type: "SystemInvitationCreated"; data: Created }
  | { type: "SystemInvitationReissued"; data: Issue }
  | { type: "SystemInvitationRevoked"; data: { revokedAt: string } }
  | { type: "SystemInvitationAccepted"; data: Account };

export const invitationStreamPrefix = "SystemInvitation-";
export const invitationStream = (id: string) => invitationStreamPrefix + id;

export function readSystemInvitation(events: CellsEvent[]) {
  const created = events.find((event) => event.type === "SystemInvitationCreated")?.data;
  if (!created) return undefined;
  const issue = events.findLast((event) => event.type === "SystemInvitationReissued")?.data ?? created;
  const account = events.find((event) => event.type === "SystemInvitationAccepted")?.data;
  const revoked = events.some((event) => event.type === "SystemInvitationRevoked");
  return { ...created, ...issue, account, revoked, expiresAt: new Date(Date.parse(issue.issuedAt) + 7 * 24 * 60 * 60 * 1000) };
}

type SystemInvitation = ReturnType<typeof readSystemInvitation>;

export function invitationStatus(invitation: NonNullable<SystemInvitation>, now: Date) {
  if (invitation.account) return "Accepted";
  if (invitation.revoked) return "Revoked";
  return now >= invitation.expiresAt ? "Expired" : "Pending";
}

export function requirePendingSystemInvitation(invitation: SystemInvitation, verifier: string, now: Date) {
  if (!invitation || invitationStatus(invitation, now) !== "Pending" ||
      !timingSafeEqual(Buffer.from(invitation.verifier, "hex"), Buffer.from(verifier, "hex"))) throw new Unavailable();
  return invitation;
}

type SystemInvitationCommand = CreateSystemInvitation | ReissueSystemInvitation | RevokeSystemInvitation | AcceptSystemInvitation;

export function decideSystemInvitation(invitation: SystemInvitation, command: ReissueSystemInvitation): Extract<SystemInvitationEvent, { type: "SystemInvitationReissued" }>;
export function decideSystemInvitation(invitation: SystemInvitation, command: SystemInvitationCommand): SystemInvitationEvent;
export function decideSystemInvitation(invitation: SystemInvitation, command: SystemInvitationCommand): SystemInvitationEvent {
  if (command.type === "AcceptSystemInvitation") {
    requirePendingSystemInvitation(invitation, command.verifier, command.acceptedAt);
    return { type: "SystemInvitationAccepted", data: command.account };
  }
  if (command.type === "CreateSystemInvitation") {
    if (invitation) throw new ConflictingId();
    const { type, ...data } = command;
    return { type: "SystemInvitationCreated", data };
  }
  if (!invitation || invitation.account || invitation.revoked) throw new Unavailable();
  if (command.type === "RevokeSystemInvitation") {
    if (invitationStatus(invitation, command.revokedAt) !== "Pending") throw new Unavailable();
    return { type: "SystemInvitationRevoked", data: { revokedAt: command.revokedAt.toISOString() } };
  }
  const { type, ...data } = command;
  return { type: "SystemInvitationReissued", data: { ...data, issue: invitation.issue + 1 } };
}
