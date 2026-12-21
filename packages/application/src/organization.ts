import type { Command, DatabasePath, Field, TablePath } from "./index.js";

export type OrganizationEvent =
  | { type: "OrganizationCreated"; data: { id: string; accountId: string; name: string } }
  | { type: "DatabaseCreated"; data: { id: string; organizationId: string; name: string } }
  | { type: "TableCreated"; data: { id: string; databaseId: string; name: string; primaryField: Field } }
  | { type: "RecordAdded"; data: { id: string; tableId: string; values: Record<string, string> } };

export class Unavailable extends Error {
  constructor() {
    super("Unavailable");
  }
}

export class ConflictingId extends Error {
  constructor() {
    super("ID already used for a different creation");
  }
}

type Created<Kind extends OrganizationEvent["type"]> = Extract<OrganizationEvent, { type: Kind }>["data"];

type Organization = {
  created?: Created<"OrganizationCreated">;
  entities: Map<string, OrganizationEvent>;
  fieldIds: Set<string>;
};

function evolve(state: Organization, event: OrganizationEvent): Organization {
  state.entities.set(event.data.id, event);
  if (event.type === "OrganizationCreated") state.created = event.data;
  if (event.type === "TableCreated") state.fieldIds.add(event.data.primaryField.id);
  return state;
}

export function replay(events: OrganizationEvent[]): Organization {
  return events.reduce(evolve, { entities: new Map(), fieldIds: new Set() });
}

export function requireOrganization(state: Organization, accountId: string) {
  if (!state.created || state.created.accountId !== accountId) throw new Unavailable();
  return state.created;
}

export function requireDatabase(state: Organization, path: DatabasePath) {
  const database = state.entities.get(path.databaseId);
  if (database?.type !== "DatabaseCreated" || database.data.organizationId !== path.organizationId) {
    throw new Unavailable();
  }
  return database.data;
}

export function requireTable(state: Organization, path: TablePath) {
  const database = requireDatabase(state, path);
  const table = state.entities.get(path.tableId);
  if (table?.type !== "TableCreated" || table.data.databaseId !== database.id) throw new Unavailable();
  return table.data;
}

function createOnce(
  state: Organization,
  id: string,
  matches: (event: OrganizationEvent) => boolean,
  create: () => OrganizationEvent,
): OrganizationEvent | undefined {
  const existing = state.entities.get(id);
  if (existing && matches(existing)) return undefined;
  if (existing || state.fieldIds.has(id)) throw new ConflictingId();
  return create();
}

export function decide(
  state: Organization,
  accountId: string,
  command: Command,
  primaryFieldId: () => string,
): OrganizationEvent | undefined {
  const { id, name } = command;
  if (command.type === "CreateOrganization") {
    if (state.created) requireOrganization(state, accountId);
    return createOnce(
      state, id,
      (event) => event.type === "OrganizationCreated" && event.data.name === name,
      () => ({ type: "OrganizationCreated", data: { id, name, accountId } }),
    );
  }

  requireOrganization(state, accountId);
  switch (command.type) {
    case "CreateDatabase":
      return createOnce(
        state, id,
        (event) => event.type === "DatabaseCreated" && event.data.name === name,
        () => ({ type: "DatabaseCreated", data: { id, organizationId: command.organizationId, name } }),
      );
    case "CreateTable": {
      const { databaseId } = command;
      requireDatabase(state, command);
      return createOnce(
        state, id,
        (event) => event.type === "TableCreated" && event.data.databaseId === databaseId && event.data.name === name,
        () => {
          const fieldId = primaryFieldId();
          if (fieldId === id || state.entities.has(fieldId) || state.fieldIds.has(fieldId)) throw new ConflictingId();
          const primaryField = { id: fieldId, name: "Name", type: "Text" } as const;
          return { type: "TableCreated", data: { id, databaseId, name, primaryField } };
        },
      );
    }
    case "AddRecord": {
      const { tableId } = command;
      const { primaryField } = requireTable(state, command);
      return createOnce(
        state, id,
        (event) => event.type === "RecordAdded" && event.data.tableId === tableId && event.data.values[primaryField.id] === name,
        () => ({ type: "RecordAdded", data: { id, tableId, values: { [primaryField.id]: name } } }),
      );
    }
  }
}
