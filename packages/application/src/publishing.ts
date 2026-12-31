import type { PublicationPreview } from "./review.js";
import { z } from "zod";
import { id, tablePathSchema, type TablePath } from "./schema.js";
import { Unavailable, type OrganizationAccess } from "./organization.js";
import { readTableHistory } from "./queries.js";
import { VersionConflict, type StreamStore } from "./store.js";

const revisionSchema = z.string().regex(/^[1-9]\d{0,19}$/);
const destinationSchema = z.strictObject({
  origin: z.url().refine((value) => {
    const url = new URL(value);
    return url.protocol === "http:" && url.hostname === "127.0.0.1" && value === url.origin;
  }),
  repo: z.string().regex(/^did:plc:[a-z2-7]{24}$/),
  collection: z.string().regex(/^social\.cells\.[a-z][a-z0-9]{0,62}\.views\.[a-z][a-zA-Z0-9]{0,62}$/),
});
export const publishingConfigSchema = z.strictObject({ path: tablePathSchema, destination: destinationSchema });

export type PublicDestination = z.infer<typeof destinationSchema>;
export type PublishingConfig = z.infer<typeof publishingConfigSchema>;

export const publishViewSchema = z.strictObject({
  type: z.literal("PublishView"), ...tablePathSchema.shape, fieldId: id, revision: revisionSchema, destination: destinationSchema,
});
export type PublishView = z.infer<typeof publishViewSchema>;

export type PublicationStatus = {
  type: "GetPublicationStatus";
  phase: "Private" | "Publishing" | "Published" | "Update pending";
  canPublish: boolean;
  url?: string;
  blocked?: boolean;
  retrying: boolean;
  revision: string;
  initialRevision: string | null;
  completedRevision: string | null;
};
export type PublishViewResult =
  | { type: "ViewMadePublic" }
  | { type: "ReviewRequired"; preview: PublicationPreview };

type Publication = { revision: string; destination: PublicDestination };
export type PublishingEvent =
  | { type: "ViewMadePublic"; data: Publication & { path: TablePath; accountId: string; fieldId: string; publisher: string; name: string; address: string } }
  | { type: "PublicationCompleted"; data: Publication };

export function publicPath(collection: string) {
  const [, , publisher, , view] = collection.split(".");
  return `/${publisher}/views/${view!.replace(/[A-Z]/g, c => "-" + c.toLowerCase())}`;
}

export function publishingStream(path: TablePath) {
  return `Publishing-${path.organizationId}/${path.databaseId}/${path.tableId}`;
}

function sameDestination(left: PublicDestination, right: PublicDestination) {
  return left.origin === right.origin && left.repo === right.repo && left.collection === right.collection;
}

export type PublishingOptions = {
  store: StreamStore;
  accountId: string;
  preconfiguredOrganization?: OrganizationAccess;
  publishing?: PublishingConfig;
  retrying?: () => boolean;
};

export function createPublishing({ store, accountId, preconfiguredOrganization, publishing, retrying }: PublishingOptions) {
  const binding = publishing && publishingConfigSchema.parse(publishing);

  async function inspect({ organizationId, databaseId, tableId }: TablePath, history?: Awaited<ReturnType<StreamStore["read"]>>) {
    const path = { organizationId, databaseId, tableId };
    const table = await readTableHistory(store, accountId, path, preconfiguredOrganization);
    const field = table.view.fields[0]!;
    const stream = publishingStream(path);
    const destination = binding && stream === publishingStream(binding.path) ? binding.destination : undefined;
    const { version, events } = history ?? await store.read(stream);
    const first = events[0];
    const publicView = first?.type === "ViewMadePublic" ? first.data : undefined;
    if (publicView && (!destination || !sameDestination(publicView.destination, destination)
      || publishingStream(publicView.path) !== stream || publicView.accountId !== accountId || publicView.fieldId !== field.id)) {
      throw new Unavailable();
    }
    const completed = events.findLast((event) => event.type === "PublicationCompleted")?.data.revision;
    return { path, ...table, field, stream, version, publicView, completed, destination };
  }

  type State = Awaited<ReturnType<typeof inspect>>;

  function summarize({ path, view, field, revision, organizationName, databaseName, destination }: State): PublicationPreview {
    if (!destination) throw new Unavailable();
    const recordCount = view.records.length;
    let disclosure = `Anyone will be able to read and copy the Name of all ${recordCount} records, including the Names of records you add later.`;
    if (recordCount === 0) {
      disclosure = "There are no records yet. Anyone will be able to read and copy the Names of records you add later.";
    } else if (recordCount === 1) {
      disclosure = "Anyone will be able to read and copy the Name of the one record and the Names of records you add later.";
    }
    return {
      type: "PreviewPublication", path, field, revision: String(revision), recordCount,
      organizationName, databaseName, tableName: view.table.name, destination: { ...destination },
      message: `${view.table.name} · Published by ${organizationName}. ${disclosure} Blank Names and future edits will also be public. Others can keep copies.`,
    };
  }

  function phaseOf({ publicView, completed, revision }: State) {
    if (!publicView) return "Private";
    if (!completed) return "Publishing";
    return BigInt(completed) >= revision ? "Published" : "Update pending";
  }

  return {
    async preview(path: TablePath) {
      return summarize(await inspect(path));
    },
    async status(path: TablePath): Promise<PublicationStatus> {
      const state = await inspect(path);
      const { revision, publicView, completed, destination } = state;
      const phase = phaseOf(state);
      return {
        type: "GetPublicationStatus", phase, revision: String(revision), initialRevision: publicView?.revision ?? null,
        completedRevision: completed ?? null, retrying: !!(publicView && phase !== "Published" && retrying?.()),
        canPublish: !!destination && phase === "Private",
      };
    },
    async publish(command: PublishView): Promise<PublishViewResult> {
      const state = await inspect(command);
      const { fieldId, revision, destination } = command;
      if (!state.destination || state.field.id !== fieldId) throw new Unavailable();
      // A matching approval covers later records, even when the original reply was lost.
      if (!sameDestination(state.destination, destination) || (!state.publicView && String(state.revision) !== revision)) {
        return { type: "ReviewRequired", preview: summarize(state) };
      }
      if (state.publicView) return { type: "ViewMadePublic" };
      try {
        await store.append(state.stream, state.version, {
          type: "ViewMadePublic", data: { path: state.path, destination, fieldId, revision, accountId,
            publisher: state.organizationName, name: state.view.table.name, address: publicPath(destination.collection) },
        });
      } catch (error) {
        const committed = await inspect(command).catch(() => undefined);
        if (!committed?.publicView) throw error;
      }
      return { type: "ViewMadePublic" };
    },
    async outstanding() {
      if (!binding) return;
      // The host can start before the bound Table has been created.
      const history = await store.read(publishingStream(binding.path));
      if (history.events[0]?.type !== "ViewMadePublic") return;
      const { publicView, revision, completed, view, edits } = await inspect(binding.path, history);
      if (!publicView || revision < BigInt(publicView.revision) || (completed && revision <= BigInt(completed))) return;
      // A lost reply may leave an intermediate revision public. Only consider
      // values that were current at approval or later.
      const approved = BigInt(publicView.revision);
      const rows = view.records.map(({ id, values }) => ({
        id, name: values[publicView.fieldId]!, earlierNames: new Set<string>(),
      }));
      const byId = new Map(rows.map(row => [row.id, row]));
      for (const edit of edits) {
        if (edit.revision > approved) byId.get(edit.recordId)!.earlierNames.add(edit.previous);
      }
      return {
        revision: String(revision), destination: publicView.destination, rows, name: publicView.name, publisher: publicView.publisher,
      };
    },
    async recordPublication(command: Publication & { type: "RecordPublication" }) {
      if (!binding) throw new Unavailable();
      const { destination, revision } = command;
      const position = BigInt(revisionSchema.parse(revision));
      for (let attempt = 1; ; attempt++) {
        const { path, stream, version, publicView, completed, affectsView } = await inspect(binding.path);
        if (!publicView || !sameDestination(destination, publicView.destination) || position < BigInt(publicView.revision)
          || !affectsView(position)) throw new Unavailable();
        if (completed && position <= BigInt(completed)) return;
        try {
          await store.append(stream, version, { type: "PublicationCompleted", data: { revision, destination } });
          return;
        } catch (error) {
          if (error instanceof VersionConflict && attempt < 5) continue;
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
