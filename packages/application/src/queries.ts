import { listDatabases, requireDatabase, requireTable, tablesIn } from "./database.js";
import type { PublicationStatus } from "./publishing.js";
import type { PublicationPreview } from "./review.js";
import type { NamedEntity, Query, TablePath, TableView } from "./schema.js";
import { listOrganizations, requireOrganization, Unavailable, type OrganizationAccess } from "./organization.js";
import { databaseStream, organizationStream, organizationStreamPrefix, type CellsEvent, type StreamStore } from "./store.js";

export type ReadModel =
  | { type: "ListOrganizations"; organizations: NamedEntity[]; incomplete?: boolean }
  | { type: "ListDatabases"; databases: NamedEntity[] }
  | { type: "ListTables"; databaseName: string; tables: NamedEntity[] }
  | TableView | PublicationPreview | PublicationStatus;

function named({ id, name }: NamedEntity): NamedEntity {
  return { id, name };
}

export async function readTableHistory(
  store: StreamStore, accountId: string, path: TablePath, configured?: OrganizationAccess,
) {
  const organization = await requireOrganization(store, path.organizationId, accountId, configured);
  const { events } = await store.read(databaseStream(path));
  const { database, table } = requireTable(events, path);
  const view: TableView = {
    type: "OpenTable", table: named(table), fields: [{ ...table.primaryField }], records: [],
  };
  const records = new Map<string, TableView["records"][number]>();
  const edits: { revision: bigint; recordId: string; previous: string }[] = [];
  function affectsTable(event: CellsEvent | undefined) {
    return (event?.type === "TableCreated" && event.data.id === table.id)
      || ((event?.type === "RecordAdded" || event?.type === "CellEdited") && event.data.tableId === table.id);
  }

  let revision = 0n;
  for (const [index, event] of events.entries()) {
    if (!affectsTable(event)) continue;
    revision = BigInt(index + 1);
    if (event.type === "RecordAdded") {
      const { id, values } = event.data;
      records.set(id, { id, values: { ...values } });
    } else if (event.type === "CellEdited") {
      const { recordId, fieldId, value } = event.data;
      const record = records.get(recordId);
      if (!record) throw new Error("Cell edit precedes its record");
      edits.push({ revision, recordId, previous: record.values[fieldId]! });
      record.values[fieldId] = value;
    }
  }
  view.records = [...records.values()];
  return {
    view, revision, edits,
    affectsView: (position: bigint) => affectsTable(events[Number(position - 1n)]),
    organizationName: organization.name,
    databaseName: database.name,
  };
}

export async function readTable(
  store: StreamStore, accountId: string, path: TablePath, configured?: OrganizationAccess,
): Promise<{ view: TableView; revision: bigint }> {
  const { view, revision } = await readTableHistory(store, accountId, path, configured);
  return { view, revision };
}

export async function readModel(
  store: StreamStore, accountId: string, query: Exclude<Query, { type: "PreviewPublication" | "GetPublicationStatus" }>, configured?: OrganizationAccess,
): Promise<ReadModel> {
  if (query.type === "ListOrganizations") {
    return { type: query.type, organizations: await listOrganizations(store, accountId, configured) };
  }
  if (query.type === "OpenTable") return (await readTable(store, accountId, query, configured)).view;

  await requireOrganization(store, query.organizationId, accountId, configured);
  if (query.type === "ListDatabases") {
    const databases = await listDatabases(store, query.organizationId);
    return { type: query.type, databases: databases.map(named) };
  }

  return listTables(store, query);
}

async function listTables(store: Pick<StreamStore, "read">, query: { organizationId: string; databaseId: string }): Promise<Extract<ReadModel, { type: "ListTables" }>> {
  const { events } = await store.read(databaseStream(query));
  const { name: databaseName } = requireDatabase(events, query);
  return { type: "ListTables", databaseName, tables: tablesIn(events, query.databaseId).map(named) };
}

// The caller has a separate read grant. Do not sign in as the historical author.
export async function inspectOrganization(store: Pick<StreamStore, "listStreams" | "read">) {
  const streams = await store.listStreams(organizationStreamPrefix);
  if (streams.length !== 1) throw new Unavailable();
  const { events } = await store.read(streams[0]!);
  const first = events[0];
  if (first?.type !== "OrganizationCreated" || streams[0] !== organizationStream(first.data.id)) throw new Unavailable();
  const { id: organizationId, creatorDid, accountId } = first.data;
  const databases = [];
  for (const database of await listDatabases(store, organizationId)) {
    const path = { organizationId, databaseId: database.id };
    const { tables } = await listTables(store, path);
    const linked = events.length === 1 && database.accountId === accountId && creatorDid && /^did:[a-z0-9]+:\S+$/.test(creatorDid);
    databases.push({ ...named(database), accountId: database.accountId, ...(linked && { did: creatorDid }), tables });
  }
  return { organization: named(first.data), databases };
}
