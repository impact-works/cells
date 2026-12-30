import { timingSafeEqual } from "node:crypto";
import type { Account } from "./identity.js";
import { ConflictingId, Unavailable } from "./organization.js";
import type { CellsEvent } from "./store.js";

type Issue = { id: string; email: string; issue: number; issuedAt: string; verifier: string };
export type CreateInvitation = Issue & { type: "CreateInvitation" };
type AcceptInvitation = { type: "AcceptInvitation"; verifier: string; acceptedAt: Date; account: Account };
export type InvitationEvent = { type: "InvitationCreated"; data: Issue }
  | { type: "InvitationAccepted"; data: Account };

export const invitationStreamPrefix = "Invitation-";
export const invitationStream = (id: string) => invitationStreamPrefix + id;

export function readInvitation(events: CellsEvent[]) {
  const issue = events.find((event) => event.type === "InvitationCreated")?.data;
  if (!issue) return undefined;
  const account = events.find((event) => event.type === "InvitationAccepted")?.data;
  return { ...issue, account, expiresAt: new Date(Date.parse(issue.issuedAt) + 7 * 24 * 60 * 60 * 1000) };
}

export function requirePendingInvitation(events: CellsEvent[], verifier: string, now: Date) {
  const invitation = readInvitation(events);
  if (!invitation || invitation.account || now >= invitation.expiresAt ||
      !timingSafeEqual(Buffer.from(invitation.verifier, "hex"), Buffer.from(verifier, "hex"))) throw new Unavailable();
  return invitation;
}

export function decideInvitation(events: CellsEvent[], command: CreateInvitation | AcceptInvitation): InvitationEvent {
  if (command.type === "AcceptInvitation") {
    requirePendingInvitation(events, command.verifier, command.acceptedAt);
    return { type: "InvitationAccepted", data: command.account };
  }
  if (readInvitation(events)) throw new ConflictingId();
  const { type, ...data } = command;
  return { type: "InvitationCreated", data };
}
