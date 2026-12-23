import { listDatabases, requireDatabase, requireTable } from "./database.js";
import type { Query, ReadModel, TablePath, TableView } from "./index.js";
import { listOrganizations, requireOrganization, type OrganizationAccess } from "./organization.js";
import { databaseStream, type StreamStore } from "./store.js";

export async function readTable(
  store: StreamStore, accountId: string, path: TablePath, configured?: OrganizationAccess,
): Promise<{ view: TableView; revision: bigint }> {
  await requireOrganization(store, path.organizationId, accountId, configured);
  const { events } = await store.read(databaseStream(path));
  const { id, name, primaryField } = requireTable(events, path);
  const records: TableView["records"] = [];
  let revision = 0n;
  for (const [index, event] of events.entries()) {
    if (event.type === "TableCreated" && event.data.id === id) revision = BigInt(index + 1);
    if (event.type === "RecordAdded" && event.data.tableId === id) {
      revision = BigInt(index + 1);
      records.push({ id: event.data.id, values: { ...event.data.values } });
    }
  }
  return {
    view: { type: "OpenTable", table: { id, name }, fields: [{ ...primaryField }], records },
    revision,
  };
}

export async function readModel(
  store: StreamStore, accountId: string, query: Query, configured?: OrganizationAccess,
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
