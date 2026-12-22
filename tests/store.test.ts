import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { VersionConflict } from "@cells/application";
import { atprotoConfigFromEnv, openAtprotoOrganizationStore } from "../packages/local/src/atproto.js";
import { openMemoryStore } from "../packages/local/src/memory.js";
import { openSQLiteStore } from "../packages/local/src/sqlite.js";

const wildflowerId = "8e45e017-6811-4e93-90c6-29dc44b0424b";
const created = {
  type: "OrganizationCreated",
  data: { id: wildflowerId, name: "Wildflower", accountId: "colleen" },
} as const;
const database = {
  type: "DatabaseCreated",
  data: { id: "8e45e017-6811-4e93-90c6-29dc44b0424c", organizationId: wildflowerId, name: "Wildflower Ski Days" },
} as const;
const another = {
  ...database,
  data: { ...database.data, id: "8e45e017-6811-4e93-90c6-29dc44b0424d" },
};

test("reopens and discovers the creator's Organization", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "cells-store-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, "cells.sqlite");
  const writer = await openSQLiteStore(file);
  try {
    await writer.append(wildflowerId, 0n, created);
  } finally {
    await writer.close();
  }

  const reader = await openSQLiteStore(file);
  try {
    assert.deepEqual(await reader.read(wildflowerId), { version: 1n, events: [created] });
    assert.deepEqual(await reader.organizationIds(), [wildflowerId]);
  } finally {
    await reader.close();
  }
});

const backends = process.env.CELLS_ATPROTO_TEST === "1" ? ["memory", "SQLite", "AT Protocol"] : ["memory", "SQLite"];
for (const storage of backends) {
  test(`${storage} discovers committed Organizations and accepts a current version after a stale append`, async (t) => {
    const directory = storage === "SQLite" ? await mkdtemp(join(tmpdir(), "cells-store-")) : undefined;
    if (directory) t.after(() => rm(directory, { recursive: true, force: true }));
    const sqlite = directory ? await openSQLiteStore(join(directory, "cells.sqlite")) : undefined;
    const store = storage === "AT Protocol"
      ? openAtprotoOrganizationStore({
        ...atprotoConfigFromEnv(),
        collection: `com.example.run${randomUUID().replaceAll("-", "")}.event`,
      })
      : sqlite ?? openMemoryStore();
    try {
      assert.deepEqual(await store.organizationIds(), []);
      assert.deepEqual(await store.read(wildflowerId), { version: 0n, events: [] });
      await store.append(wildflowerId, 0n, created);
      assert.deepEqual(await store.organizationIds(), [wildflowerId]);
      await store.append(wildflowerId, 1n, database);
      await assert.rejects(store.append(wildflowerId, 1n, database), VersionConflict);
      const { version } = await store.read(wildflowerId);
      assert.equal(version, 2n);
      await store.append(wildflowerId, version, another);
      assert.deepEqual(await store.read(wildflowerId), { version: 3n, events: [created, database, another] });
    } finally {
      await sqlite?.close();
    }
  });
}
