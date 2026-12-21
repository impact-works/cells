import type { OrganizationEvent } from "./organization.js";

export interface OrganizationStore {
  organizationIds(): Promise<string[]>;
  read(organizationId: string): Promise<{ version: bigint; events: OrganizationEvent[] }>;
  append(organizationId: string, expectedVersion: bigint, event: OrganizationEvent): Promise<void>;
}

export class VersionConflict extends Error {
  constructor(cause?: unknown) {
    super("Organization stream version changed", { cause });
  }
}
