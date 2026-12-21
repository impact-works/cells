import type { NamedEntity, Query, ReadModel } from "./index.js";
import { replay, requireDatabase, requireOrganization, requireTable } from "./organization.js";
import type { OrganizationStore } from "./store.js";

export async function readModel(store: OrganizationStore, accountId: string, query: Query): Promise<ReadModel> {
  if (query.type === "ListOrganizations") {
    const organizations: NamedEntity[] = [];
    for (const id of await store.organizationIds()) {
      const { events } = await store.read(id);
      const created = events[0];
      if (created?.type === "OrganizationCreated" && created.data.accountId === accountId) {
        organizations.push({ id: created.data.id, name: created.data.name });
      }
    }
    return { type: "ListOrganizations", organizations };
  }

  const { events } = await store.read(query.organizationId);
  const state = replay(events);
  requireOrganization(state, accountId);

  switch (query.type) {
    case "ListDatabases":
      return {
        type: "ListDatabases",
        databases: events.filter((event) => event.type === "DatabaseCreated")
          .map(({ data: { id, name } }) => ({ id, name })),
      };
    case "ListTables":
      requireDatabase(state, query);
      return {
        type: "ListTables",
        tables: events.filter((event) => event.type === "TableCreated")
          .filter(({ data }) => data.databaseId === query.databaseId)
          .map(({ data: { id, name } }) => ({ id, name })),
      };
    case "OpenTable": {
      const { id, name, primaryField } = requireTable(state, query);
      return {
        type: "OpenTable",
        table: { id, name },
        fields: [{ ...primaryField }],
        records: events.filter((event) => event.type === "RecordAdded")
          .filter(({ data }) => data.tableId === id)
          .map(({ data: { id, values } }) => ({ id, values: { ...values } })),
      };
    }
  }
}
