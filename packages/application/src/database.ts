import type { Command, DatabasePath, Field, TablePath } from "./index.js";
import { ConflictingId, Unavailable } from "./organization.js";
import { databaseStream, databaseStreamPrefix, type CellsEvent, type StreamStore } from "./store.js";

export type DatabaseEvent =
  | { type: "DatabaseCreated"; data: { id: string; accountId: string; organizationId: string; name: string } }
  | { type: "TableCreated"; data: { id: string; accountId: string; databaseId: string; name: string; primaryField: Field } }
  | { type: "RecordAdded"; data: { id: string; accountId: string; tableId: string; values: Record<string, string> } };

type DatabaseCommand = Exclude<Command, { type: "CreateOrganization" }>;

export function databaseCreated(events: CellsEvent[], path: DatabasePath) {
  const first = events[0];
  return first?.type === "DatabaseCreated"
    && first.data.id === path.databaseId && first.data.organizationId === path.organizationId ? first.data : undefined;
}

export function requireDatabase(events: CellsEvent[], path: DatabasePath) {
  const database = databaseCreated(events, path);
  if (!database) throw new Unavailable();
  return database;
}

export function requireTable(events: CellsEvent[], path: TablePath) {
  requireDatabase(events, path);
  const table = events.filter((event) => event.type === "TableCreated")
    .find(({ data }) => data.id === path.tableId && data.databaseId === path.databaseId);
  if (!table) throw new Unavailable();
  return table.data;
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

function usesId(events: CellsEvent[], id: string): boolean {
  return events.some((event) => {
    switch (event.type) {
      case "DatabaseCreated":
      case "RecordAdded":
        return event.data.id === id;
      case "TableCreated":
        return event.data.id === id || event.data.primaryField.id === id;
      default:
        return false;
    }
  });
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
      if (events.some((event) => event.type === "TableCreated" && event.data.id === id
        && event.data.databaseId === databaseId && event.data.name === name && event.data.accountId === accountId)) return;
      const fieldId = newFieldId();
      if (fieldId === id) throw new ConflictingId();
      const primaryField: Field = { id: fieldId, name: "Name", type: "Text" };
      return { type: "TableCreated", data: { id, accountId, databaseId, name, primaryField } };
    }
    case "AddRecord": {
      const { tableId } = command;
      const { primaryField } = requireTable(events, command);
      if (events.some((event) => event.type === "RecordAdded" && event.data.id === id
        && event.data.tableId === tableId && event.data.values[primaryField.id] === name
        && event.data.accountId === accountId)) return;
      return { type: "RecordAdded", data: { id, accountId, tableId, values: { [primaryField.id]: name } } };
    }
  }
}

export async function checkDatabaseIds(
  store: StreamStore, path: DatabasePath, events: CellsEvent[], event: DatabaseEvent,
): Promise<void> {
  const ids = event.type === "TableCreated" ? [event.data.id, event.data.primaryField.id] : [event.data.id];
  const available = (history: CellsEvent[]) => ids.every((id) => !usesId(history, id));
  if (ids.includes(path.organizationId) || !available(events)) throw new ConflictingId();
  const target = databaseStream(path);
  for (const stream of await store.listStreams(databaseStreamPrefix(path.organizationId))) {
    if (stream !== target && !available((await store.read(stream)).events)) throw new ConflictingId();
  }
}
