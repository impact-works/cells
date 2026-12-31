import type { Account } from "./identity.js";
import { decideDatabase } from "./database.js";
import { ConflictingId, LegacyOrganizationStream, prepareOrganization, requireOrganization, Unavailable } from "./organization.js";
import { createPublishing, publishViewSchema, type PublishingOptions, type PublishView, type PublishViewResult } from "./publishing.js";
import { readModel, type ReadModel } from "./queries.js";
import { commandSchema, id as idSchema, name, querySchema, type Command, type Query } from "./schema.js";
import { databaseStream, organizationStream, VersionConflict, type CellsEvent, type StreamStore } from "./store.js";

export { checkStore, ConflictingId, LegacyOrganizationStream, Unavailable, type OrganizationAccess } from "./organization.js";
export { createPublicationDelivery, publicPath, publishingConfigSchema, publishingStream, publishViewSchema,
  type PublicationStatus, type PublicDestination, type PublishingConfig, type PublishView, type PublishViewResult } from "./publishing.js";
export type { PublicationPreview } from "./review.js";
export { readTable, type ReadModel } from "./queries.js";
export { commandSchema, querySchema, tablePathSchema, type Command, type Query, type NamedEntity, type Field,
  type OrganizationPath, type DatabasePath, type TablePath, type TableView } from "./schema.js";
export { databaseStream, databaseStreamPrefix, organizationStream, type CellsEvent, type StreamStore, VersionConflict } from "./store.js";

export interface Cells {
  execute(command: Command): Promise<{ id: string }>;
  query(query: Query): Promise<ReadModel>;
  publishView(command: PublishView): Promise<PublishViewResult>;
}

// Keep edits and publication approvals in order across the host's sessions.
const writes = new WeakMap<StreamStore, Map<string, Promise<unknown>>>();

export function createCells(options: PublishingOptions & { newId: () => string; creatorDid?: string }): Cells {
  const { accountId, store, newId, preconfiguredOrganization, publishing, retrying } = options;
  const configured = preconfiguredOrganization && {
    ...preconfiguredOrganization,
    id: idSchema.parse(preconfiguredOrganization.id),
    name: name.parse(preconfiguredOrganization.name),
  };
  const publication = createPublishing({ store, accountId, preconfiguredOrganization: configured, publishing, retrying });
  const pending = writes.get(store) ?? new Map<string, Promise<unknown>>();
  writes.set(store, pending);

  async function serialize<T>(organizationId: string, work: () => Promise<T>): Promise<T> {
    const previous = pending.get(organizationId) ?? Promise.resolve();
    const current = previous.then(work, work);
    pending.set(organizationId, current);
    try {
      return await current;
    } finally {
      if (pending.get(organizationId) === current) pending.delete(organizationId);
    }
  }

  async function commit(stream: string, prepare: () => Promise<{ version: bigint; event?: CellsEvent }>) {
    for (let attempt = 1; ; attempt++) {
      const { version, event } = await prepare();
      if (!event) return;
      try {
        await store.append(stream, version, event);
        return;
      } catch (error) {
        if (error instanceof VersionConflict && attempt < 5) continue;

        // A lost reply can hide a successful append. Recheck authority and intent.
        try {
          if (!(await prepare()).event) return;
        } catch (recoveryError) {
          if (recoveryError instanceof Unavailable || recoveryError instanceof ConflictingId
              || recoveryError instanceof LegacyOrganizationStream) throw recoveryError;
          // If storage is still unreachable, preserve the original append failure.
        }
        throw error;
      }
    }
  }

  function write(command: Command) {
    if (command.type === "CreateOrganization") {
      return commit(organizationStream(command.id), () => prepareOrganization(store, accountId, command, configured, options.creatorDid));
    }

    const { organizationId, id } = command;
    const path = command.type === "CreateDatabase" ? { organizationId, databaseId: id } : command;
    const stream = databaseStream(path);
    // Generate the Field ID only on first creation and keep it across version conflicts.
    let fieldId: string | undefined;
    const primaryFieldId = () => (fieldId ??= idSchema.parse(newId()));
    return commit(stream, async () => {
      await requireOrganization(store, organizationId, accountId, configured);
      const { version, events } = await store.read(stream);
      return { version, event: decideDatabase(events, accountId, command, primaryFieldId) };
    });
  }

  return {
    async execute(input) {
      const command = commandSchema.parse(input);
      const organizationId = command.type === "CreateOrganization" ? command.id : command.organizationId;
      await serialize(organizationId, () => write(command));
      return { id: command.id };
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

export { createIdentity, SystemInvitationDeliveryUnknown, type Account, type Identity, type IdentityOptions, type VerifiedPrincipal, type SystemInvitationEmails, type SystemInvitationEmailStatus,
  type SystemInvitationMessage, type SystemInvitationSummary } from "./identity.js";
export { inspectOrganization } from "./queries.js";

export type PublicView = {
  publisher: string; name: string; uri: string; origin: string; collection: string;
  rows: { id: string; name: string }[];
};

export type AccountCells = ((account: Account, current: () => boolean, session?: object) => {
  query: Cells["query"];
  execute(command: Command): Promise<{ id: string } | { authorize: string }>;
  publishView?(command: PublishView): Promise<PublishViewResult | { authorize: string }>;
}) & { readPublic?(path: string): Promise<PublicView> };
