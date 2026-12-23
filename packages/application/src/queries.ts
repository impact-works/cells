import { listDatabases, requireDatabase, requireTable } from "./database.js";
import type { Query, ReadModel, TablePath, TableView } from "./index.js";
import { listOrganizations, requireOrganization, type OrganizationAccess } from "./organization.js";
import { databaseStream, type StreamStore } from "./store.js";

export async function readTableHistory(
  store: StreamStore, accountId: string, path: TablePath, configured?: OrganizationAccess,
) {
  const organization = await requireOrganization(store, path.organizationId, accountId, configured);
  const { events } = await store.read(databaseStream(path));
  const { id, name, primaryField } = requireTable(events, path);
  const database = requireDatabase(events, path);
  const records: TableView["records"] = [];
  const positions = new Set<bigint>();
  let revision = 0n;
  for (const [index, event] of events.entries()) {
    if (event.type === "TableCreated" && event.data.id === id) {
      revision = BigInt(index + 1);
      positions.add(revision);
    }
    if (event.type === "RecordAdded" && event.data.tableId === id) {
      revision = BigInt(index + 1);
      positions.add(revision);
      records.push({ id: event.data.id, values: { ...event.data.values } });
    }
  }
  return {
    view: { type: "OpenTable", table: { id, name }, fields: [{ ...primaryField }], records },
    revision,
    affectsView: (position: bigint) => positions.has(position),
    organizationName: organization.name,
    databaseName: database.name,
  } satisfies { view: TableView; revision: bigint; affectsView(position: bigint): boolean; organizationName: string; databaseName: string };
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
    return { type: query.type, databases: databases.map(({ id, name }) => ({ id, name })) };
  }

  const { events } = await store.read(databaseStream(query));
  requireDatabase(events, query);
  return {
    type: query.type,
    tables: events.filter((event) => event.type === "TableCreated")
      .filter(({ data }) => data.databaseId === query.databaseId)
      .map(({ data: { id, name } }) => ({ id, name })),
  };
}
