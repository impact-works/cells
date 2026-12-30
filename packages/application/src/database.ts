import type { Command, DatabasePath, Field, TablePath } from "./schema.js";
import { ConflictingId, Unavailable } from "./organization.js";
import { databaseStreamPrefix, type CellsEvent, type StreamStore } from "./store.js";

export type DatabaseEvent =
  | { type: "DatabaseCreated"; data: { id: string; accountId: string; organizationId: string; name: string } }
  | { type: "TableCreated"; data: { id: string; accountId: string; databaseId: string; name: string; primaryField: Field } }
  | { type: "RecordAdded"; data: { id: string; accountId: string; tableId: string; values: Record<string, string> } }
  | { type: "CellEdited"; data: { id: string; accountId: string; tableId: string; recordId: string; fieldId: string; value: string } };

type DatabaseCommand = Exclude<Command, { type: "CreateOrganization" }>;

function databaseCreated(events: CellsEvent[], path: DatabasePath) {
  const first = events[0];
  return first?.type === "DatabaseCreated"
    && first.data.id === path.databaseId && first.data.organizationId === path.organizationId ? first.data : undefined;
}

export function requireDatabase(events: CellsEvent[], path: DatabasePath) {
  const database = databaseCreated(events, path);
  if (!database) throw new Unavailable();
  return database;
}

export function tablesIn(events: CellsEvent[], databaseId: string) {
  const tables = [];
  for (const { type, data } of events) {
    if (type === "TableCreated" && data.databaseId === databaseId) tables.push(data);
  }
  return tables;
}

export function requireTable(events: CellsEvent[], path: TablePath) {
  const database = requireDatabase(events, path);
  const table = tablesIn(events, database.id).find(({ id }) => id === path.tableId);
  if (!table) throw new Unavailable();
  return { database, table };
}

export async function listDatabases(store: Pick<StreamStore, "listStreams" | "read">, organizationId: string) {
  const prefix = databaseStreamPrefix(organizationId);
  const databases = [];
  for (const stream of await store.listStreams(prefix)) {
    const { events } = await store.read(stream);
    const database = databaseCreated(events, { organizationId, databaseId: stream.slice(prefix.length) });
    if (database) databases.push(database);
  }
  return databases;
}

export function decideDatabase(
  events: CellsEvent[], accountId: string, command: DatabaseCommand, newFieldId: () => string,
): DatabaseEvent | undefined {
  const { id, organizationId } = command;

  function requireUnusedIds(...ids: string[]) {
    if (ids.includes(organizationId)) throw new ConflictingId();
    for (const { type, data } of events) {
      if (type === "TableCreated" && ids.includes(data.primaryField.id)) throw new ConflictingId();
      if ((type === "DatabaseCreated" || type === "TableCreated" || type === "RecordAdded")
        && ids.includes(data.id)) throw new ConflictingId();
    }
  }

  switch (command.type) {
    case "CreateDatabase": {
      const { name } = command;
      const existing = databaseCreated(events, { organizationId, databaseId: id });
      if (existing?.name === name && existing.accountId === accountId) return;
      if (events.length) throw new ConflictingId();
      requireUnusedIds(id);
      return { type: "DatabaseCreated", data: { id, accountId, organizationId, name } };
    }
    case "CreateTable": {
      const { databaseId, name } = command;
      requireDatabase(events, command);
      if (tablesIn(events, databaseId).some((table) =>
        table.id === id && table.name === name && table.accountId === accountId)) return;
      const fieldId = newFieldId();
      if (fieldId === id) throw new ConflictingId();
      requireUnusedIds(id, fieldId);
      const primaryField: Field = { id: fieldId, name: "Name", type: "Text" };
      return { type: "TableCreated", data: { id, accountId, databaseId, name, primaryField } };
    }
    case "AddRecord": {
      const { tableId, name } = command;
      const { table } = requireTable(events, command);
      const fieldId = table.primaryField.id;
      if (events.some(({ type, data }) => type === "RecordAdded" && data.id === id
        && data.tableId === tableId && data.values[fieldId] === name && data.accountId === accountId)) return;
      requireUnusedIds(id);
      return { type: "RecordAdded", data: { id, accountId, tableId, values: { [fieldId]: name } } };
    }
    case "EditCell": {
      const { tableId, recordId, fieldId, value } = command;
      const { table } = requireTable(events, command);
      if (fieldId !== table.primaryField.id || !events.some(({ type, data }) =>
        type === "RecordAdded" && data.id === recordId && data.tableId === tableId)) throw new Unavailable();

      const accepted = events.find(({ type, data }) => type === "CellEdited" && data.id === id);
      if (accepted?.type === "CellEdited") {
        const { data } = accepted;
        if (data.accountId === accountId && data.tableId === tableId && data.recordId === recordId
          && data.fieldId === fieldId && data.value === value) return;
        throw new ConflictingId();
      }
      return { type: "CellEdited", data: { id, accountId, tableId, recordId, fieldId, value } };
    }
  }
}
