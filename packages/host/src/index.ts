import { randomUUID } from "node:crypto";
import { checkStore, createCells, publishingConfigSchema,
  type Cells, type OrganizationAccess, type PublishingConfig, type StreamStore } from "@cells/application";
import type { AtprotoEventStoreOptions } from "emmett-atproto";
import type { openPublicationConsumer } from "@cells/publishing";
import { openGroupHost } from "./group-host.js";
import { openMemoryStore } from "@cells/storage/memory";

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
    const { openAtprotoStreamStore } = await import("@cells/storage/atproto");
    return { ...openAtprotoStreamStore(atproto), async close() {} };
  }
  if (file === undefined) return { ...openMemoryStore(), async close() {} };
  const { openSQLiteStore } = await import("@cells/storage/sqlite");
  return openSQLiteStore(file);
}

export async function openCellsOnStore(
  store: HostStore, { accountId, preconfiguredOrganization, publishing }: HostOptions,
): Promise<Cells & { close(): Promise<void> }> {
  let delivery: ReturnType<typeof openPublicationConsumer> | undefined;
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
          // A failed reply can hide a commit. The consumer rereads the stream.
          delivery?.onAppend(stream, event);
        }
      },
    };
    const options = { accountId, preconfiguredOrganization: configured, publishing: binding };
    const cells = createCells({ ...options, store: committed, newId: randomUUID, retrying: () => delivery?.retrying() ?? false });
    if (publishing && binding && configured?.accountId === accountId) {
      const { openPublicationConsumer } = await import("@cells/publishing");
      delivery = openPublicationConsumer({
        ...options, store, publishing: binding, writeFetch: publishing.writeFetch,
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

export async function openLocalCells(file: string, accountId: string) {
  if (process.env.CELLS_STORAGE === "group-host") {
    const { nclt, roomsPath, roomCollection } = await import("@cells/publishing/nclt");
    const { atproto, publicFetch } = await openGroupHost(file);
    return openCellsOnStore(await openStore(undefined, atproto), {
      accountId, preconfiguredOrganization: nclt,
      publishing: {
        path: roomsPath,
        destination: { origin: atproto.pds, repo: atproto.repo, collection: roomCollection },
        writeFetch: publicFetch,
      },
    });
  }
  if (process.env.CELLS_STORAGE === "atproto") {
    const { atprotoConfigFromEnv } = await import("@cells/storage/atproto");
    return openCells({ atproto: atprotoConfigFromEnv(), accountId });
  }
  return openCells({ file, accountId });
}

export { createJoinSessions } from "./join-sessions.js";
export { createJoinAccounts, type ExistingOAuth } from "./identity.js";
export { createExistingOAuth } from "./identity-oauth.js";
export { listenJoinWeb, openJoinConnection } from "./join.js";
