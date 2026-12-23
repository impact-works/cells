import { randomUUID } from "node:crypto";
import { checkStore, createCells, databaseStream, publishingConfigSchema, publishingStream,
  type Cells, type OrganizationAccess, type PublishingConfig, type StreamStore, type TablePath } from "@cells/application";
import type { AtprotoEventStoreOptions } from "emmett-atproto";
import type { openPublicationConsumer } from "./delivery.js";
import { openGroupHost } from "./group-host.js";
import { openMemoryStore } from "./memory.js";

export { openGroupHost };

type HostOptions = {
  accountId: string;
  preconfiguredOrganization?: OrganizationAccess;
  publishing?: PublishingConfig & { writeFetch: typeof fetch };
};
type CellsOptions = HostOptions & (
  { file?: string; atproto?: never } | { atproto: AtprotoEventStoreOptions; file?: never }
);
type HostStore = StreamStore & { close(): Promise<void> };

async function openStore(file?: string, atproto?: AtprotoEventStoreOptions): Promise<HostStore> {
  if (atproto !== undefined) {
    const { openAtprotoStreamStore } = await import("./atproto.js");
    return { ...openAtprotoStreamStore(atproto), async close() {} };
  }
  if (file === undefined) return { ...openMemoryStore(), async close() {} };
  const { openSQLiteStore } = await import("./sqlite.js");
  return openSQLiteStore(file);
}

export async function openCellsOnStore(
  store: HostStore, { accountId, preconfiguredOrganization, publishing }: HostOptions,
): Promise<Cells & { close(): Promise<void> }> {
  let delivery: Awaited<ReturnType<typeof openPublicationConsumer>> | undefined;
  try {
    const configured = preconfiguredOrganization && {
      ...preconfiguredOrganization, id: preconfiguredOrganization.id.toLowerCase(),
    };
    const binding = publishing && publishingConfigSchema.parse({ path: publishing.path, destination: publishing.destination });
    if (binding && binding.path.organizationId !== configured?.id) {
      throw new Error("Publication path must belong to the configured Organization");
    }
    await checkStore(store);
    const committed: StreamStore = {
      ...store,
      async append(stream, version, event) {
        try {
          await store.append(stream, version, event);
        } finally {
          // An append can commit before its reply fails. The consumer reads the
          // committed stream, so a notification never implies a successful save.
          if (binding && ((event.type === "ViewMadePublic" && stream === publishingStream(binding.path))
            || (event.type === "RecordAdded" && stream === databaseStream(binding.path)
            && event.data.tableId === binding.path.tableId))) delivery?.notify();
        }
      },
    };
    const cells = createCells({ accountId, store: committed, newId: randomUUID, preconfiguredOrganization: configured,
      publishing: binding, retrying: () => delivery?.retrying() ?? false });
    if (publishing && binding && configured?.accountId === accountId) {
      const { openPublicationConsumer } = await import("./delivery.js");
      delivery = await openPublicationConsumer({
        accountId, preconfiguredOrganization: configured, store, publishing: binding, writeFetch: publishing.writeFetch,
      });
    }
    return {
      ...cells,
      async close() {
        try {
          await delivery?.close();
        } finally {
          await store.close();
        }
      },
    };
  } catch (error) {
    await store.close();
    throw error;
  }
}

export async function openCells({ file, atproto, ...options }: CellsOptions) {
  if (atproto && options.publishing) throw new Error("AT Protocol publishing requires a Group Host configuration");
  return openCellsOnStore(await openStore(file, atproto), options);
}

export async function openGroupCells(configPath: string, {
  accountId, organization, path, collection,
}: { accountId: string; organization: OrganizationAccess; path: TablePath; collection: string }) {
  if (organization.id.toLowerCase() !== path.organizationId.toLowerCase()) {
    throw new Error("Publication path must belong to the configured Organization");
  }
  const { atproto, publicFetch } = await openGroupHost(configPath);
  return openCellsOnStore(await openStore(undefined, atproto), {
    accountId, preconfiguredOrganization: organization,
    publishing: { path, destination: { origin: atproto.pds, repo: atproto.repo, collection }, writeFetch: publicFetch },
  });
}

export async function openLocalCells(file: string, accountId: string) {
  if (process.env.CELLS_STORAGE === "group-host") {
    const { nclt, roomsPath, roomCollection } = await import("./nclt.js");
    return openGroupCells(file, { accountId, organization: nclt, path: roomsPath, collection: roomCollection });
  }
  if (process.env.CELLS_STORAGE === "atproto") {
    const { atprotoConfigFromEnv } = await import("./atproto.js");
    return openCells({ atproto: atprotoConfigFromEnv(), accountId });
  }
  return openCells({ file, accountId });
}
