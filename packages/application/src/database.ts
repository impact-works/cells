import type { Command, DatabasePath, Field, TablePath } from "./schema.js";
import { ConflictingId, Unavailable } from "./organization.js";
import { databaseStream, databaseStreamPrefix, type CellsEvent, type StreamStore } from "./store.js";

export type DatabaseEvent =
  | { type: "DatabaseCreated"; data: { id: string; accountId: string; organizationId: string; name: string } }
  | { type: "TableCreated"; data: { id: string; accountId: string; databaseId: string; name: string; primaryField: Field } }
  | { type: "RecordAdded"; data: { id: string; accountId: string; tableId: string; values: Record<string, string> } };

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

export async function listDatabases(store: StreamStore, organizationId: string) {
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
  const { id, name, organizationId } = command;
  switch (command.type) {
    case "CreateDatabase": {
      const existing = databaseCreated(events, { organizationId, databaseId: id });
      if (existing?.name === name && existing.accountId === accountId) return;
      if (events.length) throw new ConflictingId();
      return { type: "DatabaseCreated", data: { id, accountId, organizationId, name } };
    }
    case "CreateTable": {
      const { databaseId } = command;
      requireDatabase(events, command);
      if (tablesIn(events, databaseId).some((table) =>
        table.id === id && table.name === name && table.accountId === accountId)) return;
      const fieldId = newFieldId();
      if (fieldId === id) throw new ConflictingId();
      const primaryField: Field = { id: fieldId, name: "Name", type: "Text" };
      return { type: "TableCreated", data: { id, accountId, databaseId, name, primaryField } };
    }
    case "AddRecord": {
      const { tableId } = command;
      const { table } = requireTable(events, command);
      const fieldId = table.primaryField.id;
      if (events.some(({ type, data }) => type === "RecordAdded" && data.id === id
        && data.tableId === tableId && data.values[fieldId] === name && data.accountId === accountId)) return;
      return { type: "RecordAdded", data: { id, accountId, tableId, values: { [fieldId]: name } } };
    }
  }
}

export async function checkDatabaseIds(
  store: StreamStore, path: DatabasePath, events: CellsEvent[], event: DatabaseEvent,
): Promise<void> {
  const ids = event.type === "TableCreated" ? [event.data.id, event.data.primaryField.id] : [event.data.id];
  function check(history: CellsEvent[]) {
    for (const { type, data } of history) {
      if (type === "TableCreated" && ids.includes(data.primaryField.id)) throw new ConflictingId();
      if ((type === "DatabaseCreated" || type === "TableCreated" || type === "RecordAdded")
        && ids.includes(data.id)) throw new ConflictingId();
    }
  }
  if (ids.includes(path.organizationId)) throw new ConflictingId();
  check(events);
  const target = databaseStream(path);
  for (const stream of await store.listStreams(databaseStreamPrefix(path.organizationId))) {
    if (stream !== target) check((await store.read(stream)).events);
  }
}
