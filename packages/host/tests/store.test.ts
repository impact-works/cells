import { session } from "../../../scripts/test-resources.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  databaseStreamPrefix, organizationStream, Unavailable, type CellsEvent, type ReadModel,
} from "@cells/application";
import { openCells } from "@cells/host";
import { openSQLiteStore } from "@cells/storage/sqlite";
import { created, database, orgStream, sqliteFile, wildflowerId } from "@cells/storage/testing";

test("reopening a legacy SQLite store fails and leaves its mixed events intact", async (t) => {
  const file = await sqliteFile(t);
  const legacyDatabase = { type: "DatabaseCreated", data: {
    id: database.data.id, organizationId: wildflowerId, name: "Wildflower Ski Days",
  } };
  {
    await using writer = await session(openSQLiteStore(file));
    await writer.append(orgStream, 0n, created);
    await writer.append(orgStream, 1n, legacyDatabase as CellsEvent);
  }

  await assert.rejects(openCells({ accountId: "colleen", file }), /fresh.*store/i);
  await using reader = await session(openSQLiteStore(file));
  assert.deepEqual(await reader.read(orgStream), { version: 2n, events: [created, legacyDatabase] });
  assert.deepEqual(await reader.listStreams(databaseStreamPrefix(wildflowerId)), []);
});

test("reopening a configured Organization's SQLite data without its binding cannot claim it", async (t) => {
  const file = await sqliteFile(t);
  const organizationId = "7036a4e4-3af8-48d2-85bd-8f79b4b0473a";
  const databaseId = "7036a4e4-3af8-48d2-85bd-8f79b4b0473b";
  const tableId = "7036a4e4-3af8-48d2-85bd-8f79b4b0473c";
  const preconfiguredOrganization = { id: organizationId, name: "NCLT", accountId: "matt" };
  const open = { type: "OpenTable", organizationId, databaseId, tableId } as const;
  let saved: ReadModel;
  {
    await using write = await session(openCells({ accountId: "matt", file, preconfiguredOrganization }));
    await write.execute({ type: "CreateDatabase", id: databaseId, organizationId, name: "606 Arts Space" });
    await write.execute({ type: "CreateTable", id: tableId, organizationId, databaseId, name: "Rooms" });
    saved = await write.query(open);
  }

  {
    await using unconfigured = await session(openCells({ accountId: "colleen", file }));
    await assert.rejects(unconfigured.execute({ type: "CreateOrganization", id: organizationId, name: "NCLT" }), Unavailable);
    await assert.rejects(unconfigured.query(open), Unavailable);
  }
  {
    await using store = await session(openSQLiteStore(file));
    assert.deepEqual(await store.read(organizationStream(organizationId)), { version: 0n, events: [] });
  }
  await using configured = await session(openCells({ accountId: "matt", file, preconfiguredOrganization }));
  assert.deepEqual(await configured.query(open), saved);
});

test("a configured binding cannot override a different local creator in SQLite", async (t) => {
  const file = await sqliteFile(t);
  {
    await using writer = await session(openCells({ accountId: "colleen", file }));
    await writer.execute({ type: "CreateOrganization", id: wildflowerId, name: "Wildflower" });
  }

  await using configured = await session(openCells({
    accountId: "matt", file,
    preconfiguredOrganization: { id: wildflowerId, name: "Wildflower", accountId: "matt" },
  }));
  await assert.rejects(configured.query({ type: "ListOrganizations" }), Unavailable);
  await assert.rejects(configured.query({ type: "ListDatabases", organizationId: wildflowerId }), Unavailable);
});
