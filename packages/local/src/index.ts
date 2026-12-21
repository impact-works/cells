import { randomUUID } from "node:crypto";
import { createCells, type Cells } from "@cells/application";
import { openMemoryStore } from "./memory.js";

export async function openCells({ accountId, file }: { accountId: string; file?: string }): Promise<Cells & { close(): Promise<void> }> {
  if (file === undefined) {
    return { ...createCells({ accountId, store: openMemoryStore(), newId: randomUUID }), async close() {} };
  }

  const { openSQLiteStore } = await import("./sqlite.js");
  const store = await openSQLiteStore(file);
  return { ...createCells({ accountId, store, newId: randomUUID }), close: store.close };
}
