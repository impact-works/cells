import { ConflictingId } from "./organization.js";
import type { CellsEvent } from "./store.js";

type Issue = { id: string; email: string; issue: number; issuedAt: string; verifier: string };
export type CreateInvitation = Issue & { type: "CreateInvitation" };
export type InvitationEvent = { type: "InvitationCreated"; data: Issue };

export const invitationStreamPrefix = "Invitation-";
export const invitationStream = (id: string) => invitationStreamPrefix + id;

export function readInvitation(events: CellsEvent[]): Issue | undefined {
  return events.find((event) => event.type === "InvitationCreated")?.data;
}

export function decideInvitation(events: CellsEvent[], { type, ...data }: CreateInvitation): InvitationEvent {
  if (readInvitation(events)) throw new ConflictingId();
  return { type: "InvitationCreated", data };
}
