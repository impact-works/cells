import { randomUUID } from "node:crypto";
import { checkStore, createCells, type Cells, type OrganizationAccess, type StreamStore } from "@cells/application";
import type { AtprotoEventStoreOptions } from "emmett-atproto";
import { openMemoryStore } from "./memory.js";

export { openGroupHost } from "./group-host.js";

type CellsOptions = { accountId: string; preconfiguredOrganization?: OrganizationAccess } & (
  { file?: string; atproto?: never } | { atproto: AtprotoEventStoreOptions; file?: never }
);

async function openStore(file?: string, atproto?: AtprotoEventStoreOptions): Promise<StreamStore & { close(): Promise<void> }> {
  if (atproto !== undefined) {
    const { openAtprotoStreamStore } = await import("./atproto.js");
    return { ...openAtprotoStreamStore(atproto), async close() {} };
  }
  if (file === undefined) return { ...openMemoryStore(), async close() {} };
  const { openSQLiteStore } = await import("./sqlite.js");
  return openSQLiteStore(file);
}

export async function openCells({
  accountId, file, atproto, preconfiguredOrganization,
}: CellsOptions): Promise<Cells & { close(): Promise<void> }> {
  const store = await openStore(file, atproto);
  try {
    await checkStore(store);
    return {
      ...createCells({ accountId, store, newId: randomUUID, preconfiguredOrganization }),
      close: store.close,
    };
  } catch (error) {
    await store.close();
    throw error;
  }
}
