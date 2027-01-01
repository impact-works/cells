import type { SystemInvitationEvent } from "./invitation.js";
import type { AccountCreated } from "./identity.js";
import type { PublishingEvent } from "./publishing.js";
import type { DatabaseEvent } from "./database.js";
import type { DatabasePath } from "./schema.js";
import type { OrganizationEvent } from "./organization.js";

export type CellsEvent = OrganizationEvent | DatabaseEvent | PublishingEvent | SystemInvitationEvent | AccountCreated;

export interface StreamStore {
  read(stream: string): Promise<{ version: bigint; events: CellsEvent[] }>;
  append(stream: string, expectedVersion: bigint, event: CellsEvent): Promise<void>;
  listStreams(prefix: string): Promise<string[]>;
}

export const organizationStreamPrefix = "Organization-";

export function organizationStream(organizationId: string): string {
  return organizationStreamPrefix + organizationId;
}

export function databaseStreamPrefix(organizationId: string): string {
  return `Database-${organizationId}/`;
}

export function databaseStream(path: DatabasePath): string {
  return databaseStreamPrefix(path.organizationId) + path.databaseId;
}

export class VersionConflict extends Error {
  constructor(cause?: unknown) {
    super("Stream version changed", { cause });
  }
}
