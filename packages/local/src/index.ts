import { randomUUID } from "node:crypto";
import { createCells, type Cells } from "@cells/application";
import type { AtprotoEventStoreOptions } from "emmett-atproto";
import { openMemoryStore } from "./memory.js";

export { openGroupHost } from "./group-host.js";

type CellsOptions = { accountId: string } & (
  { file?: string; atproto?: never } | { atproto: AtprotoEventStoreOptions; file?: never }
);

export async function openCells({ accountId, file, atproto }: CellsOptions): Promise<Cells & { close(): Promise<void> }> {
  if (atproto !== undefined) {
    const { openAtprotoOrganizationStore } = await import("./atproto.js");
    return { ...createCells({ accountId, store: openAtprotoOrganizationStore(atproto), newId: randomUUID }), async close() {} };
  }
  if (file === undefined) {
    return { ...createCells({ accountId, store: openMemoryStore(), newId: randomUUID }), async close() {} };
  }

  const { openSQLiteStore } = await import("./sqlite.js");
  const store = await openSQLiteStore(file);
  return { ...createCells({ accountId, store, newId: randomUUID }), close: store.close };
}
