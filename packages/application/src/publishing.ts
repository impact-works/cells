import { z } from "zod";
import type { Field, TablePath } from "./index.js";
import { Unavailable, type OrganizationAccess } from "./organization.js";
import { readTableHistory } from "./queries.js";
import { VersionConflict, type StreamStore } from "./store.js";

const id = z.uuid().toLowerCase();
const pathSchema = z.strictObject({ organizationId: id, databaseId: id, tableId: id });
const revisionSchema = z.string().regex(/^[1-9]\d{0,19}$/);
const destinationSchema = z.strictObject({
  origin: z.url().refine((value) => {
    const url = new URL(value);
    return url.protocol === "http:" && url.hostname === "127.0.0.1" && value === url.origin;
  }),
  repo: z.string().regex(/^did:plc:[a-z2-7]{24}$/),
  collection: z.string().regex(/^test\.nclt\.[a-zA-Z][a-zA-Z0-9]*$/),
});
export const publishingConfigSchema = z.strictObject({ path: pathSchema, destination: destinationSchema });

export type PublicDestination = z.infer<typeof destinationSchema>;
export type PublishingConfig = z.infer<typeof publishingConfigSchema>;

export const publishViewSchema = z.strictObject({
  type: z.literal("PublishView"), ...pathSchema.shape, fieldId: id, revision: revisionSchema, destination: destinationSchema,
});
export type PublishView = z.infer<typeof publishViewSchema>;

export type PublicationPreview = {
  type: "PreviewPublication";
  path: TablePath;
  field: Field;
  revision: string;
  recordCount: number;
  organizationName: string;
  databaseName: string;
  tableName: string;
  message: string;
  destination: PublicDestination;
};
export type PublicationStatus = {
  type: "GetPublicationStatus";
  phase: "Private" | "Publishing" | "Published" | "Update pending";
  canPublish: boolean;
  retrying: boolean;
  revision: string;
  initialRevision: string | null;
  completedRevision: string | null;
};
export type PublishViewResult =
  | { type: "ViewMadePublic" }
  | { type: "ReviewRequired"; preview: PublicationPreview };

type ViewMadePublic = {
  type: "ViewMadePublic";
  data: { path: TablePath; accountId: string; fieldId: string; revision: string; destination: PublicDestination };
};
type PublicationCompleted = {
  type: "PublicationCompleted";
  data: { revision: string; destination: PublicDestination };
};
export type PublishingEvent = ViewMadePublic | PublicationCompleted;

export function publishingStream(path: TablePath) {
  return `Publishing-${path.organizationId}/${path.databaseId}/${path.tableId}`;
}

function sameDestination(left: PublicDestination, right: PublicDestination) {
  return left.origin === right.origin && left.repo === right.repo && left.collection === right.collection;
}

type PublishingOptions = {
  store: StreamStore;
  accountId: string;
  preconfiguredOrganization?: OrganizationAccess;
  publishing?: PublishingConfig;
  retrying?: () => boolean;
};

export function createPublishing({ store, accountId, preconfiguredOrganization, publishing, retrying }: PublishingOptions) {
  const binding = publishing && publishingConfigSchema.parse(publishing);

  function configuredFor(path: TablePath) {
    return binding && publishingStream(path) === publishingStream(binding.path) ? binding.destination : undefined;
  }

  async function inspect(path: TablePath) {
    const table = await readTableHistory(store, accountId, path, preconfiguredOrganization);
    const field = table.view.fields[0]!;
    const stream = publishingStream(path);
    const destination = configuredFor(path);
    const { version, events } = await store.read(stream);
    const first = events[0];
    const publicView = first?.type === "ViewMadePublic" ? first.data : undefined;
    if (publicView && (!destination || !sameDestination(publicView.destination, destination)
      || publishingStream(publicView.path) !== stream || publicView.accountId !== accountId || publicView.fieldId !== field.id)) {
      throw new Unavailable();
    }
    const completed = events.findLast((event) => event.type === "PublicationCompleted")?.data.revision;
    return { path, ...table, field, stream, version, publicView, completed, destination };
  }

  function summarize({ path, view, field, revision, organizationName, databaseName, destination }: Awaited<ReturnType<typeof inspect>>): PublicationPreview {
    if (!destination) throw new Unavailable();
    const recordCount = view.records.length;
    let disclosure = `Anyone will be able to read and copy the Name of all ${recordCount} Rooms, including the Names of Rooms you add later.`;
    if (recordCount === 0) {
      disclosure = "There are no Rooms yet. Anyone will be able to read and copy the Names of Rooms you add later.";
    } else if (recordCount === 1) {
      disclosure = "Anyone will be able to read and copy the Name of the one Room and the Names of Rooms you add later.";
    }
    return {
      type: "PreviewPublication", path: { organizationId: path.organizationId, databaseId: path.databaseId, tableId: path.tableId },
      field, revision: String(revision), recordCount, organizationName, databaseName, tableName: view.table.name, destination: { ...destination },
      message: `${disclosure} Others can keep copies.`,
    };
  }

  return {
    async preview(path: TablePath) {
      return summarize(await inspect(path));
    },
    async status(path: TablePath): Promise<PublicationStatus> {
      const { revision, publicView, completed, destination } = await inspect(path);
      const phase = !publicView ? "Private" : !completed ? "Publishing" : BigInt(completed) >= revision ? "Published" : "Update pending";
      return {
        type: "GetPublicationStatus", phase, revision: String(revision), initialRevision: publicView?.revision ?? null,
        completedRevision: completed ?? null, retrying: !!(publicView && phase !== "Published" && retrying?.()),
        canPublish: !!destination && phase === "Private",
      };
    },
    async publish(command: PublishView): Promise<PublishViewResult> {
      const state = await inspect(command);
      if (!state.destination || state.field.id !== command.fieldId) throw new Unavailable();
      if (!sameDestination(state.destination, command.destination)) return { type: "ReviewRequired", preview: summarize(state) };
      if (state.publicView) {
        if (state.publicView.revision !== command.revision) return { type: "ReviewRequired", preview: summarize(state) };
        return { type: "ViewMadePublic" };
      }
      if (String(state.revision) !== command.revision) return { type: "ReviewRequired", preview: summarize(state) };
      const { path, field, destination, revision } = summarize(state);
      try {
        await store.append(state.stream, state.version, {
          type: "ViewMadePublic", data: { path, destination, fieldId: field.id, revision, accountId },
        });
      } catch (error) {
        const committed = await inspect(command).catch(() => undefined);
        if (committed?.publicView?.revision !== command.revision) throw error;
      }
      return { type: "ViewMadePublic" };
    },
    async outstanding() {
      if (!binding) return;
      const { publicView, revision, completed, view } = await inspect(binding.path);
      if (!publicView || revision < BigInt(publicView.revision) || (completed && revision <= BigInt(completed))) return;
      return {
        revision: String(revision), destination: publicView.destination,
        rooms: view.records.map(({ id, values }) => ({ id, name: values[publicView.fieldId]! })),
      };
    },
    async recordPublication(command: { type: "RecordPublication"; destination: PublicDestination; revision: string }) {
      if (!binding) throw new Unavailable();
      const { destination, revision } = command;
      const position = BigInt(revisionSchema.parse(revision));
      for (let attempt = 0; ; ++attempt) {
        const { path, stream, version, publicView, completed, affectsView } = await inspect(binding.path);
        if (!publicView || !sameDestination(destination, publicView.destination) || position < BigInt(publicView.revision)
          || !affectsView(position)) throw new Unavailable();
        if (completed && position <= BigInt(completed)) return;
        try {
          await store.append(stream, version, { type: "PublicationCompleted", data: { revision, destination } });
          return;
        } catch (error) {
          if (error instanceof VersionConflict && attempt < 4) continue;
          const committed = await inspect(path).catch(() => undefined);
          if (committed?.completed && BigInt(committed.completed) >= position) return;
          throw error;
        }
      }
    },
  };
}

// Only hosts with the trusted publishing binding construct the delivery port.
// Its RecordPublication command never enters the public command schema.
export function createPublicationDelivery(options: PublishingOptions) {
  const { outstanding, recordPublication } = createPublishing(options);
  return { outstanding, recordPublication };
}
