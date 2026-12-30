import type { NamedEntity } from "./schema.js";
import { databaseStreamPrefix, organizationStream, organizationStreamPrefix, type CellsEvent, type StreamStore } from "./store.js";

export type OrganizationAccess = NamedEntity & { accountId: string };
export type OrganizationEvent = { type: "OrganizationCreated"; data: OrganizationAccess & { creatorDid?: string } };

export class Unavailable extends Error {
  constructor() {
    super("Unavailable");
  }
}

export class ConflictingId extends Error {
  constructor() {
    super("ID already used for a different request");
  }
}

export class LegacyOrganizationStream extends Error {
  constructor() {
    super("This Cells store contains legacy mixed Organization history. Start Cells with a fresh demo store.");
  }
}

function checkOrganizationHistory(events: CellsEvent[]): void {
  if (events.some((event) => event.type !== "OrganizationCreated")) throw new LegacyOrganizationStream();
}

export async function checkStore(store: StreamStore): Promise<void> {
  for (const stream of await store.listStreams(organizationStreamPrefix)) {
    checkOrganizationHistory((await store.read(stream)).events);
  }
}

async function loadOrganization(
  store: StreamStore, organizationId: string, accountId: string, configured?: OrganizationAccess,
): Promise<{ version: bigint; organization?: OrganizationAccess }> {
  if (configured && (configured.id !== organizationId || configured.accountId !== accountId)) throw new Unavailable();
  const { version, events } = await store.read(organizationStream(organizationId));
  const first = events[0];
  const local = first?.type === "OrganizationCreated" ? first.data : undefined;
  if (local && (local.id !== organizationId || local.accountId !== accountId || (configured && local.name !== configured.name))) {
    throw new Unavailable();
  }
  checkOrganizationHistory(events);
  return { version, organization: configured ?? local };
}

export async function prepareOrganization(
  store: StreamStore, accountId: string, { id, name }: NamedEntity, configured?: OrganizationAccess, creatorDid?: string,
): Promise<{ version: bigint; event?: OrganizationEvent }> {
  const { version, organization } = await loadOrganization(store, id, accountId, configured);
  if (organization) {
    if (organization.name !== name) throw new ConflictingId();
    return { version };
  }
  // Databases may belong to a host-configured Organization with no local creation event.
  if ((await store.listStreams(databaseStreamPrefix(id))).length) throw new Unavailable();
  return { version, event: { type: "OrganizationCreated", data: { id, accountId, name, ...(creatorDid && { creatorDid }) } } };
}

export async function requireOrganization(
  store: StreamStore, organizationId: string, accountId: string, configured?: OrganizationAccess,
): Promise<OrganizationAccess> {
  const { organization } = await loadOrganization(store, organizationId, accountId, configured);
  if (!organization) throw new Unavailable();
  return organization;
}

export async function listOrganizations(
  store: StreamStore, accountId: string, configured?: OrganizationAccess,
): Promise<NamedEntity[]> {
  if (configured) {
    if (configured.accountId !== accountId) return [];
    const { id, name } = await requireOrganization(store, configured.id, accountId, configured);
    return [{ id, name }];
  }

  const organizations: NamedEntity[] = [];
  for (const stream of await store.listStreams(organizationStreamPrefix)) {
    const { events } = await store.read(stream);
    const first = events[0];
    if (first?.type !== "OrganizationCreated") continue;
    const { id, name, accountId: creator } = first.data;
    if (creator === accountId && stream === organizationStream(id)) {
      checkOrganizationHistory(events);
      organizations.push({ id, name });
    }
  }
  return organizations;
}
