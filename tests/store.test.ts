import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  databaseStream, databaseStreamPrefix, organizationStream, Unavailable, VersionConflict, type CellsEvent, type ReadModel,
} from "@cells/application";
import { openCells } from "@cells/local";
import { openAtprotoStreamStore } from "../packages/local/src/atproto.js";
import { openMemoryStore } from "../packages/local/src/memory.js";
import { openSQLiteStore } from "../packages/local/src/sqlite.js";
import { atprotoTestConfig } from "./support/atproto.js";

const wildflowerId = "8e45e017-6811-4e93-90c6-29dc44b0424b";
const created = {
  type: "OrganizationCreated",
  data: { id: wildflowerId, name: "Wildflower", accountId: "colleen" },
} as const;
const database = {
  type: "DatabaseCreated",
  data: { id: "8e45e017-6811-4e93-90c6-29dc44b0424c", organizationId: wildflowerId, name: "Wildflower Ski Days", accountId: "colleen" },
} as const;
const table = {
  type: "TableCreated",
  data: {
    id: "8e45e017-6811-4e93-90c6-29dc44b0424d", databaseId: database.data.id, name: "Kids", accountId: "colleen",
    primaryField: { id: "8e45e017-6811-4e93-90c6-29dc44b0424e", name: "Name", type: "Text" },
  },
} as const;

const orgStream = organizationStream(wildflowerId);
const dbStream = databaseStream({ organizationId: wildflowerId, databaseId: database.data.id });

test("reopens and discovers an Organization and its separate Database in SQLite", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "cells-store-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, "cells.sqlite");
  const writer = await openSQLiteStore(file);
  try {
    await writer.append(orgStream, 0n, created);
    await writer.append(dbStream, 0n, database);
  } finally {
    await writer.close();
  }

  const reader = await openSQLiteStore(file);
  try {
    assert.deepEqual(await reader.read(orgStream), { version: 1n, events: [created] });
    assert.deepEqual(await reader.read(dbStream), { version: 1n, events: [database] });
    assert.deepEqual(await reader.listStreams("Organization-"), [orgStream]);
    assert.deepEqual(await reader.listStreams(databaseStreamPrefix(wildflowerId)), [dbStream]);
  } finally {
    await reader.close();
  }
});

test("reopening a legacy SQLite store fails and leaves its mixed events intact", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "cells-store-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, "cells.sqlite");
  const legacyDatabase = { type: "DatabaseCreated", data: {
    id: database.data.id, organizationId: wildflowerId, name: "Wildflower Ski Days",
  } };
  const writer = await openSQLiteStore(file);
  try {
    await writer.append(orgStream, 0n, created);
    await writer.append(orgStream, 1n, legacyDatabase as CellsEvent);
  } finally {
    await writer.close();
  }

  await assert.rejects(openCells({ accountId: "colleen", file }), /fresh.*store/i);
  const reader = await openSQLiteStore(file);
  try {
    assert.deepEqual(await reader.read(orgStream), { version: 2n, events: [created, legacyDatabase] });
    assert.deepEqual(await reader.listStreams(databaseStreamPrefix(wildflowerId)), []);
  } finally {
    await reader.close();
  }
});

test("reopening a configured Organization's SQLite data without its binding cannot claim it", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "cells-store-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, "cells.sqlite");
  const organizationId = "7036a4e4-3af8-48d2-85bd-8f79b4b0473a";
  const databaseId = "7036a4e4-3af8-48d2-85bd-8f79b4b0473b";
  const tableId = "7036a4e4-3af8-48d2-85bd-8f79b4b0473c";
  const preconfiguredOrganization = { id: organizationId, name: "NCLT", accountId: "matt" };
  const open = { type: "OpenTable", organizationId, databaseId, tableId } as const;
  const write = await openCells({ accountId: "matt", file, preconfiguredOrganization });
  let saved: ReadModel;
  try {
    await write.execute({ type: "CreateDatabase", id: databaseId, organizationId, name: "606 Arts Space" });
    await write.execute({ type: "CreateTable", id: tableId, organizationId, databaseId, name: "Rooms" });
    saved = await write.query(open);
  } finally {
    await write.close();
  }

  const unconfigured = await openCells({ accountId: "colleen", file });
  try {
    await assert.rejects(unconfigured.execute({ type: "CreateOrganization", id: organizationId, name: "NCLT" }), Unavailable);
    await assert.rejects(unconfigured.query(open), Unavailable);
  } finally {
    await unconfigured.close();
  }
  const store = await openSQLiteStore(file);
  try {
    assert.deepEqual(await store.read(organizationStream(organizationId)), { version: 0n, events: [] });
  } finally {
    await store.close();
  }
  const configured = await openCells({ accountId: "matt", file, preconfiguredOrganization });
  try {
    assert.deepEqual(await configured.query(open), saved);
  } finally {
    await configured.close();
  }
});

test("a configured binding cannot override a different local creator in SQLite", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "cells-store-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, "cells.sqlite");
  const writer = await openCells({ accountId: "colleen", file });
  try {
    await writer.execute({ type: "CreateOrganization", id: wildflowerId, name: "Wildflower" });
  } finally {
    await writer.close();
  }

  const configured = await openCells({
    accountId: "matt", file,
    preconfiguredOrganization: { id: wildflowerId, name: "Wildflower", accountId: "matt" },
  });
  try {
    await assert.rejects(configured.query({ type: "ListOrganizations" }), Unavailable);
    await assert.rejects(configured.query({ type: "ListDatabases", organizationId: wildflowerId }), Unavailable);
  } finally {
    await configured.close();
  }
});

const backends = process.env.CELLS_ATPROTO_TEST === "1" ? ["memory", "SQLite", "AT Protocol"] : ["memory", "SQLite"];
for (const storage of backends) {
  test(`${storage} discovers committed streams and accepts a current version after a stale append`, async (t) => {
    const directory = storage === "SQLite" ? await mkdtemp(join(tmpdir(), "cells-store-")) : undefined;
    if (directory) t.after(() => rm(directory, { recursive: true, force: true }));
    const sqlite = directory ? await openSQLiteStore(join(directory, "cells.sqlite")) : undefined;
    const store = storage === "AT Protocol" ? openAtprotoStreamStore(atprotoTestConfig()) : sqlite ?? openMemoryStore();
    try {
      assert.deepEqual(await store.listStreams(""), []);
      assert.deepEqual(await store.read(orgStream), { version: 0n, events: [] });
      await store.append(orgStream, 0n, created);
      await store.append(dbStream, 0n, database);
      await assert.rejects(store.append(dbStream, 0n, database), VersionConflict);
      const { version } = await store.read(dbStream);
      assert.equal(version, 1n);
      await store.append(dbStream, version, table);
      assert.deepEqual(await store.read(dbStream), { version: 2n, events: [database, table] });
      assert.deepEqual(await store.listStreams("Database-"), [dbStream]);

      await store.append("Literal-%_prefix/one", 0n, created);
      await store.append("Literal-abprefix/two", 0n, created);
      assert.deepEqual(await store.listStreams("Literal-%_prefix/"), ["Literal-%_prefix/one"]);
      assert.deepEqual(await store.listStreams("literal-"), []);
    } finally {
      await sqlite?.close();
    }
  });
}
