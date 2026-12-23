import { z } from "zod";
import { checkDatabaseIds, decideDatabase } from "./database.js";
import { ConflictingId, loadOrganization, requireOrganization, Unavailable, type OrganizationAccess } from "./organization.js";
import { createPublishing, publishViewSchema, type PublicationPreview, type PublicationStatus,
  type PublishingConfig, type PublishView, type PublishViewResult } from "./publishing.js";
import { readModel } from "./queries.js";
import { databaseStream, databaseStreamPrefix, organizationStream, VersionConflict, type StreamStore } from "./store.js";

const idSchema = z.uuid().toLowerCase();
const id = idSchema;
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
  z.strictObject({ type: z.literal("PreviewPublication"), ...table }),
  z.strictObject({ type: z.literal("GetPublicationStatus"), ...table }),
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
  | TableView | PublicationPreview | PublicationStatus;

export interface Cells {
  execute(command: Command): Promise<{ id: string }>;
  query(query: Query): Promise<ReadModel>;
  publishView(command: PublishView): Promise<PublishViewResult>;
}

// A single host serializes ID checks and appends across sibling Databases.
const writes = new WeakMap<StreamStore, Map<string, Promise<unknown>>>();

export function createCells({ accountId, store, newId, preconfiguredOrganization, publishing, retrying }: {
  accountId: string;
  store: StreamStore;
  newId: () => string;
  preconfiguredOrganization?: OrganizationAccess;
  publishing?: PublishingConfig;
  retrying?: () => boolean;
}): Cells {
  const configured = preconfiguredOrganization && {
    ...preconfiguredOrganization,
    id: id.parse(preconfiguredOrganization.id),
    name: name.parse(preconfiguredOrganization.name),
  };
  const publication = createPublishing({ store, accountId, preconfiguredOrganization: configured, publishing, retrying });
  const pending = writes.get(store) ?? new Map<string, Promise<unknown>>();
  writes.set(store, pending);

  async function execute(command: Command): Promise<{ id: string }> {
    const { id } = command;
    const organizationId = command.type === "CreateOrganization" ? id : command.organizationId;
    const path = {
      organizationId,
      databaseId: command.type === "CreateTable" || command.type === "AddRecord" ? command.databaseId : id,
    };
    const stream = command.type === "CreateOrganization" ? organizationStream(id) : databaseStream(path);
    let fieldId: string | undefined;
    const primaryFieldId = () => (fieldId ??= idSchema.parse(newId()));

    async function prepare() {
      if (command.type === "CreateOrganization") {
        const { version, organization } = await loadOrganization(store, id, accountId, configured);
        if (organization) {
          if (organization.name !== command.name) throw new ConflictingId();
          return { version };
        }
        if ((await store.listStreams(databaseStreamPrefix(id))).length > 0) throw new Unavailable();
        return { version, event: { type: "OrganizationCreated", data: { id, accountId, name: command.name } } as const };
      }

      await requireOrganization(store, organizationId, accountId, configured);
      const { version, events } = await store.read(stream);
      const event = decideDatabase(events, accountId, command, primaryFieldId);
      if (event) await checkDatabaseIds(store, path, events, event);
      return { version, event };
    }

    for (let attempt = 1; ; attempt++) {
      const { version, event } = await prepare();
      if (!event) return { id };

      try {
        await store.append(stream, version, event);
        return { id };
      } catch (error) {
        if (error instanceof VersionConflict && attempt < 5) continue;

        // The append may have committed before its reply failed. Check
        // the original intent through the same authority and path.
        const committed = await store.read(stream).catch(() => undefined);
        if (committed && !(await prepare()).event) return { id };
        throw error;
      }
    }
  }

  async function serialize<T>(organizationId: string, work: () => Promise<T>): Promise<T> {
    const previous = pending.get(organizationId);
    const current = (previous?.catch(() => undefined) ?? Promise.resolve()).then(work);
    pending.set(organizationId, current);
    try {
      return await current;
    } finally {
      if (pending.get(organizationId) === current) pending.delete(organizationId);
    }
  }

  return {
    async execute(input) {
      const command = commandSchema.parse(input);
      const organizationId = command.type === "CreateOrganization" ? command.id : command.organizationId;
      return serialize(organizationId, () => execute(command));
    },
    async query(input) {
      const query = querySchema.parse(input);
      if (query.type === "PreviewPublication") return publication.preview(query);
      if (query.type === "GetPublicationStatus") return publication.status(query);
      return readModel(store, accountId, query, configured);
    },
    async publishView(input) {
      const command = publishViewSchema.parse(input);
      return serialize(command.organizationId, () => publication.publish(command));
    },
  };
}

export { checkStore, ConflictingId, LegacyOrganizationStream, Unavailable, type OrganizationAccess } from "./organization.js";
export { readTable } from "./queries.js";
export { databaseStream, databaseStreamPrefix, organizationStream, type CellsEvent, type StreamStore, VersionConflict } from "./store.js";

export { createPublicationDelivery, publishingConfigSchema, publishingStream, publishViewSchema, type PublicationPreview, type PublicationStatus,
  type PublicDestination, type PublishingConfig, type PublishView, type PublishViewResult } from "./publishing.js";
