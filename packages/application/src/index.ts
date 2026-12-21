import { z } from "zod";
import { decide, replay } from "./organization.js";
import { readModel } from "./queries.js";
import { VersionConflict, type OrganizationStore } from "./store.js";

const id = z.uuid().toLowerCase();
const name = z.string().regex(/\S/, "Name must contain a non-whitespace character");
const organization = { organizationId: id };
const database = { ...organization, databaseId: id };
const table = { ...database, tableId: id };

export const commandSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("CreateOrganization"), id, name }),
  z.strictObject({ type: z.literal("CreateDatabase"), id, ...organization, name }),
  z.strictObject({ type: z.literal("CreateTable"), id, ...database, name }),
  z.strictObject({ type: z.literal("AddRecord"), id, ...table, name }),
]);

export const querySchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("ListOrganizations") }),
  z.strictObject({ type: z.literal("ListDatabases"), ...organization }),
  z.strictObject({ type: z.literal("ListTables"), ...database }),
  z.strictObject({ type: z.literal("OpenTable"), ...table }),
]);

export type Command = z.infer<typeof commandSchema>;
export type Query = z.infer<typeof querySchema>;
export type OrganizationPath = Pick<Extract<Query, { type: "ListDatabases" }>, "organizationId">;
export type DatabasePath = Omit<Extract<Query, { type: "ListTables" }>, "type">;
export type TablePath = Omit<Extract<Query, { type: "OpenTable" }>, "type">;

export type NamedEntity = { id: string; name: string };
export type Field = { id: string; name: "Name"; type: "Text" };
export type TableView = {
  type: "OpenTable";
  table: NamedEntity;
  fields: Field[];
  records: { id: string; values: Record<string, string> }[];
};
export type ReadModel =
  | { type: "ListOrganizations"; organizations: NamedEntity[] }
  | { type: "ListDatabases"; databases: NamedEntity[] }
  | { type: "ListTables"; tables: NamedEntity[] }
  | TableView;

export interface Cells {
  execute(command: Command): Promise<{ id: string }>;
  query(query: Query): Promise<ReadModel>;
}

export function createCells({ accountId, store, newId }: {
  accountId: string;
  store: OrganizationStore;
  newId: () => string;
}): Cells {
  return {
    async execute(input) {
      const command = commandSchema.parse(input);
      const { id } = command;
      const organizationId = command.type === "CreateOrganization" ? id : command.organizationId;
      let fieldId: string | undefined;
      const primaryFieldId = () => (fieldId ??= newId());

      for (let attempt = 1; ; attempt++) {
        const { version, events } = await store.read(organizationId);
        const event = decide(replay(events), accountId, command, primaryFieldId);
        if (!event) return { id };

        try {
          await store.append(organizationId, version, event);
          return { id };
        } catch (error) {
          if (error instanceof VersionConflict && attempt < 5) continue;

          // An append may have committed before its reply failed. Use the
          // same authority, path and original inputs when checking the ID.
          const committed = await store.read(organizationId).catch(() => undefined);
          if (committed && !decide(replay(committed.events), accountId, command, primaryFieldId)) return { id };
          throw error;
        }
      }
    },
    async query(input) {
      return readModel(store, accountId, querySchema.parse(input));
    },
  };
}

export { ConflictingId, Unavailable, type OrganizationEvent } from "./organization.js";
export { type OrganizationStore, VersionConflict } from "./store.js";
