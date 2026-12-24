import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import {
  ConflictingId, Unavailable, createCells, databaseStream, organizationStream, readTable,
  type Cells, type CellsEvent, type StreamStore, type TablePath,
} from "@cells/application";
import { approval } from "@cells/application/review";
import { openMemoryStore } from "../packages/local/src/memory.js";

function asAccount(store: StreamStore, accountId = "colleen") {
  return createCells({ store, accountId, newId: randomUUID });
}

function roster(padding = "", id = (value: string) => value) {
  const organizationId = id("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  const databaseId = id("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
  const tableId = id("cccccccc-cccc-4ccc-8ccc-cccccccccccc");
  const path = { organizationId, databaseId, tableId };
  const name = (value: string) => padding + value + padding;
  const organization = { type: "CreateOrganization", id: organizationId, name: name("Wildflower") } as const;
  const database = { type: "CreateDatabase", id: databaseId, organizationId, name: name("Wildflower Ski Days") } as const;
  const table = { type: "CreateTable", id: tableId, organizationId, databaseId, name: name("Kids") } as const;
  const record = { type: "AddRecord", id: id("dddddddd-dddd-4ddd-8ddd-dddddddddddd"), ...path, name: name("Sam") } as const;
  return { path, organization, database, table, record, commands: [organization, database, table, record] };
}

async function prepareRoster(padding = "") {
  const store = openMemoryStore();
  const cells = asAccount(store);
  const fixture = roster(padding);
  for (const command of [fixture.organization, fixture.database, fixture.table]) await cells.execute(command);
  return { store, cells, ...fixture };
}

function loseReply(store: StreamStore): StreamStore {
  return {
    ...store,
    async append(...args) {
      await store.append(...args);
      throw new Error("Reply lost after commit");
    },
  };
}

async function openTable(cells: Cells, path: TablePath) {
  const table = await cells.query({ type: "OpenTable", ...path });
  assert.equal(table.type, "OpenTable");
  return table;
}

test("equal names retain distinct identities and creation and editing preserve text verbatim", async () => {
  const { cells, store, path, organization, database, table, record } = await prepareRoster("  ");
  const sameOrganization = { ...organization, id: randomUUID() };
  const sameDatabase = { ...database, id: randomUUID() };
  const sameTable = { ...table, id: randomUUID() };
  const sameRecord = { ...record, id: randomUUID() };
  for (const command of [sameOrganization, sameDatabase, sameTable, record, sameRecord]) await cells.execute(command);

  const organizations = await cells.query({ type: "ListOrganizations" });
  assert.equal(organizations.type, "ListOrganizations");
  assert.deepEqual(new Map(organizations.organizations.map(({ id, name }) => [id, name])), new Map([
    [organization.id, "  Wildflower  "], [sameOrganization.id, "  Wildflower  "],
  ]));
  const databases = await cells.query({ type: "ListDatabases", organizationId: path.organizationId });
  assert.equal(databases.type, "ListDatabases");
  assert.deepEqual(new Map(databases.databases.map(({ id, name }) => [id, name])), new Map([
    [database.id, "  Wildflower Ski Days  "], [sameDatabase.id, "  Wildflower Ski Days  "],
  ]));
  assert.deepEqual(await cells.query({ type: "ListTables", organizationId: path.organizationId, databaseId: path.databaseId }), {
    type: "ListTables", tables: [{ id: table.id, name: "  Kids  " }, { id: sameTable.id, name: "  Kids  " }],
  });
  const view = await openTable(cells, path);
  const [field] = view.fields;
  assert.ok(field);
  assert.deepEqual(view.records, [record.id, sameRecord.id].map((id) => ({ id, values: { [field.id]: "  Sam  " } })));
  const edit = { type: "EditCell", ...path, id: randomUUID(), recordId: sameRecord.id, fieldId: field.id, value: " Sammy " } as const;
  assert.deepEqual(await cells.execute(edit), { id: edit.id });
  assert.deepEqual((await openTable(asAccount(store), path)).records, [
    { id: record.id, values: { [field.id]: "  Sam  " } },
    { id: sameRecord.id, values: { [field.id]: " Sammy " } },
  ]);
});

test("retrying a lost edit reply preserves the later accepted Name", async () => {
  const { store, cells, path, database, table, record } = await prepareRoster();
  const room = { ...record, name: "Metal studio" };
  await cells.execute(room);
  const [field] = (await openTable(cells, path)).fields;
  assert.ok(field);
  const first = { type: "EditCell", ...path, id: randomUUID(), recordId: room.id, fieldId: field.id, value: "Metal workshop" } as const;
  const second = { ...first, id: randomUUID(), value: "Metal fabrication" };

  // The command commits, but its result never reaches the first tab.
  await cells.execute(first);
  assert.deepEqual(await asAccount(store).execute(second), { id: second.id });
  assert.deepEqual(await cells.execute(first), { id: first.id });
  assert.deepEqual(await cells.execute(room), { id: room.id });
  await assert.rejects(cells.execute({ ...first, value: "Metal studio" }), ConflictingId);
  await assert.rejects(cells.execute({ ...room, name: second.value }), ConflictingId);

  const otherDatabaseId = randomUUID();
  const otherTableId = randomUUID();
  await cells.execute({ ...database, id: otherDatabaseId });
  await cells.execute({ ...table, id: otherTableId });
  const [otherField] = (await openTable(cells, { ...path, tableId: otherTableId })).fields;
  assert.ok(otherField);
  const otherRecord = { ...room, id: randomUUID(), tableId: otherTableId };
  await cells.execute(otherRecord);
  const denied = asAccount(store, "matt");
  await assert.rejects(denied.execute(first), Unavailable);
  await assert.rejects(denied.execute({ ...first, id: randomUUID() }), Unavailable);
  for (const wrongTarget of [
    { organizationId: randomUUID() }, { databaseId: otherDatabaseId }, { tableId: otherTableId },
    { recordId: otherRecord.id }, { fieldId: otherField.id },
  ]) {
    await assert.rejects(cells.execute({ ...first, ...wrongTarget }), Unavailable);
  }
  await assert.rejects(cells.execute({ ...first, tableId: otherTableId, recordId: otherRecord.id, fieldId: otherField.id }), ConflictingId);

  assert.deepEqual((await openTable(cells, path)).records, [{ id: room.id, values: { [field.id]: "Metal fabrication" } }]);
  const history = await store.read(databaseStream(path));
  assert.deepEqual(history.events.filter(({ type }) => type === "CellEdited"), [
    { type: "CellEdited", data: {
      id: first.id, accountId: "colleen", tableId: path.tableId, recordId: room.id, fieldId: field.id, value: "Metal workshop",
    } },
    { type: "CellEdited", data: {
      id: second.id, accountId: "colleen", tableId: path.tableId, recordId: room.id, fieldId: field.id, value: "Metal fabrication",
    } },
  ]);
});

test("a record can start blank and an edit can clear its Name", async () => {
  const { cells, path, record } = await prepareRoster();
  const blank = { ...record, id: randomUUID(), name: "" };
  const whitespace = { ...record, id: randomUUID(), name: " \t\n\u00a0" };
  for (const command of [record, blank, whitespace]) await cells.execute(command);
  const [field] = (await openTable(cells, path)).fields;
  assert.ok(field);
  await cells.execute({ type: "EditCell", ...path, id: randomUUID(), recordId: record.id, fieldId: field.id, value: "" });
  assert.deepEqual((await openTable(cells, path)).records, [
    { id: record.id, values: { [field.id]: "" } },
    { id: blank.id, values: { [field.id]: "" } },
    { id: whitespace.id, values: { [field.id]: " \t\n\u00a0" } },
  ]);
});

test("an edit expires the reviewed revision without changing the Room count", async () => {
  const { store, path, table, record } = await prepareRoster();
  const cells = createCells({
    store, accountId: "colleen", newId: randomUUID,
    publishing: { path, destination: {
      origin: "http://127.0.0.1:42600", repo: "did:plc:abcdefghijklmnopqrstuvwx", collection: "test.nclt.room",
    } },
  });
  const rooms = { ...record, name: "Metal studio" };
  await cells.execute(rooms);
  const tenantPath = { ...path, tableId: randomUUID() };
  await cells.execute({ ...table, id: tenantPath.tableId, name: "Tenants" });
  const tenantsBefore = await readTable(store, "colleen", tenantPath);
  const preview = await cells.query({ type: "PreviewPublication", ...path });
  assert.equal(preview.type, "PreviewPublication");

  await cells.execute({ type: "EditCell", ...path, id: randomUUID(), recordId: rooms.id, fieldId: preview.field.id, value: "" });
  assert.deepEqual(await readTable(store, "colleen", tenantPath), tenantsBefore);
  const result = await cells.publishView(approval(preview));
  assert.equal(result.type, "ReviewRequired");
  assert.notEqual(result.preview.revision, preview.revision);
  assert.equal(result.preview.recordCount, 1);
  assert.match(result.preview.message, /blank Names/i);
  assert.match(result.preview.message, /future edits/i);
});

test("a private edit precondition protects drafts after another session publishes", async () => {
  const { store, path, record } = await prepareRoster();
  const options = {
    store, accountId: "colleen", newId: randomUUID,
    publishing: { path, destination: {
      origin: "http://127.0.0.1:42600", repo: "did:plc:abcdefghijklmnopqrstuvwx", collection: "test.nclt.room",
    } },
  };
  const cells = createCells(options);
  const publisher = createCells(options);
  await cells.execute(record);
  const [field] = (await openTable(cells, path)).fields;
  assert.ok(field);
  const accepted = {
    type: "EditCell", ...path, id: randomUUID(), recordId: record.id, fieldId: field.id, value: "Sammy", onlyIfPrivate: true,
  } as const;
  assert.deepEqual(await cells.execute(accepted), { id: accepted.id });
  const preview = await publisher.query({ type: "PreviewPublication", ...path });
  assert.equal(preview.type, "PreviewPublication");
  assert.deepEqual(await publisher.publishView(approval(preview)), { type: "ViewMadePublic" });

  const draft = { ...accepted, id: randomUUID(), value: "Samuel" };
  await assert.rejects(cells.execute(draft), { message: "View is now public" });
  await assert.rejects(cells.execute({ ...draft, recordId: randomUUID() }), Unavailable);
  await assert.rejects(asAccount(store, "matt").execute(draft), Unavailable);
  assert.deepEqual(await cells.execute(accepted), { id: accepted.id });
  assert.deepEqual((await openTable(cells, path)).records, [{ id: record.id, values: { [field.id]: "Sammy" } }]);
  assert.equal((await store.read(databaseStream(path))).version, BigInt(preview.revision));

  const { onlyIfPrivate: _, ...approved } = draft;
  assert.deepEqual(await cells.execute(approved), { id: draft.id });
  assert.deepEqual((await openTable(cells, path)).records, [{ id: record.id, values: { [field.id]: "Samuel" } }]);
});

for (const type of ["CreateOrganization", "CreateDatabase", "CreateTable"] as const) {
  for (const name of ["", " \t\n\u00a0"]) {
    test(`${type} rejects a ${name ? "whitespace-only" : "zero-length"} Name`, async () => {
      const { store, cells, path, organization, commands } = await prepareRoster();
      const command = commands.find((candidate) => candidate.type === type);
      assert.ok(command);
      await assert.rejects(cells.execute({ ...command, id: randomUUID(), name }), { name: "ZodError" });
      assert.equal((await store.read(databaseStream(path))).version, 2n);
      assert.deepEqual(await cells.query({ type: "ListOrganizations" }), {
        type: "ListOrganizations", organizations: [{ id: organization.id, name: "Wildflower" }],
      });
    });
  }
}

test("identical creation retries return the original IDs and conflicting reuse fails", async () => {
  const { store, cells, path, database, table, record, commands } = await prepareRoster();
  await cells.execute(record);
  const saved = await openTable(cells, path);

  for (const command of commands) {
    assert.deepEqual(await cells.execute(command), { id: command.id });
    await assert.rejects(cells.execute({ ...command, name: "Changed" }), /already used/i);
  }
  await assert.rejects(cells.execute({ ...database, id: table.id }), /already used/i);
  const [field] = saved.fields;
  assert.ok(field);
  await assert.rejects(cells.execute({ ...record, id: field.id }), /already used/i);

  const otherTableId = randomUUID();
  await cells.execute({ ...table, id: otherTableId });
  await assert.rejects(cells.execute({ ...record, tableId: otherTableId }), /already used/i);
  assert.deepEqual(await openTable(cells, path), saved);
  assert.equal((await store.read(databaseStream(path))).version, 4n);
});

test("UUID case variants preserve one creation intent and resolve the full path", async () => {
  const store = openMemoryStore();
  const cells = asAccount(store);
  const { path, commands, record } = roster();
  const uppercase = roster("", (value) => value.toUpperCase());
  for (const command of commands) assert.deepEqual(await cells.execute(command), { id: command.id });
  for (const command of uppercase.commands) {
    assert.deepEqual(await cells.execute(command), { id: command.id.toLowerCase() });
    await assert.rejects(cells.execute({ ...command, name: "Changed" }), /already used/i);
  }

  const view = await openTable(cells, uppercase.path);
  const [field] = view.fields;
  assert.ok(field);
  assert.deepEqual(view.records, [{ id: record.id, values: { [field.id]: "Sam" } }]);
  assert.deepEqual(await cells.query({ type: "ListOrganizations" }), {
    type: "ListOrganizations", organizations: [{ id: path.organizationId, name: "Wildflower" }],
  });
  assert.equal((await store.read(databaseStream(path))).version, 3n);
});

test("invalid ancestry is unavailable even for an existing ID and original value", async () => {
  const { store, cells, path, database, table, record } = await prepareRoster();
  await cells.execute(record);
  const otherDatabaseId = randomUUID();
  await cells.execute({ ...database, id: otherDatabaseId });

  const wrongDatabase = { ...path, databaseId: otherDatabaseId };
  const wrongOrganization = { ...path, organizationId: randomUUID() };
  await assert.rejects(openTable(cells, wrongDatabase), Unavailable);
  await assert.rejects(openTable(cells, wrongOrganization), Unavailable);
  await assert.rejects(cells.execute({ ...table, organizationId: wrongOrganization.organizationId }), Unavailable);
  await assert.rejects(cells.execute({ ...record, ...wrongDatabase }), Unavailable);
  await assert.rejects(cells.execute({ ...record, tableId: randomUUID() }), Unavailable);
  assert.equal((await store.read(databaseStream(path))).version, 3n);
});

test("Matt cannot read, write or replay a successful command in Wildflower", async () => {
  const { store, cells, path, record, commands } = await prepareRoster();
  await cells.execute(record);
  const matt = asAccount(store, "matt");
  const { version: versionBeforeDenial } = await store.read(databaseStream(path));
  assert.deepEqual(await matt.query({ type: "ListOrganizations" }), {
    type: "ListOrganizations", organizations: [],
  });

  const missing = await openTable(matt, { ...path, organizationId: randomUUID() }).catch((error: unknown) => error);
  const denied = await openTable(matt, path).catch((error: unknown) => error);
  assert.ok(denied instanceof Unavailable && missing instanceof Unavailable);
  assert.equal(denied.message, missing.message);
  await assert.rejects(matt.query({ type: "ListDatabases", organizationId: path.organizationId }), Unavailable);
  await assert.rejects(matt.query({ type: "ListTables", organizationId: path.organizationId, databaseId: path.databaseId }), Unavailable);
  for (const command of [...commands, { ...record, id: randomUUID() }]) {
    await assert.rejects(matt.execute(command), Unavailable);
  }
  const { version: versionAfterDenial } = await store.read(databaseStream(path));
  assert.equal(versionAfterDenial, versionBeforeDenial);
  assert.equal((await openTable(cells, path)).records.length, 1);
});

test("a failed append leaves the saved history unchanged", async () => {
  const { store, cells, path, record } = await prepareRoster();
  const before = await store.read(databaseStream(path));
  const failed = new Error("Write failed");
  const failingCells = asAccount({ ...store, async append() { throw failed; } });
  await assert.rejects(failingCells.execute(record), failed);
  assert.deepEqual(await store.read(databaseStream(path)), before);
  assert.deepEqual((await openTable(cells, path)).records, []);
});

test("a commit with a lost reply is found by ID and leaves exactly one Sam", async () => {
  const { store, cells, path, record } = await prepareRoster();
  const uncertainCells = asAccount(loseReply(store));

  assert.deepEqual(await uncertainCells.execute(record), { id: record.id });
  assert.deepEqual(await cells.execute(record), { id: record.id });
  const saved = await openTable(cells, path);
  const [field] = saved.fields;
  assert.ok(field);
  assert.deepEqual(saved.records, [{ id: record.id, values: { [field.id]: "Sam" } }]);
  assert.equal((await store.read(databaseStream(path))).version, 3n);
});

test("a stale write re-evaluates intent and preserves both valid changes", async () => {
  const { store, cells, path, record } = await prepareRoster();
  const concurrentRecord = { ...record, id: randomUUID(), name: "Jo" };
  let interleaved = false;
  const staleCells = asAccount({
    ...store,
    async append(...args) {
      if (!interleaved) {
        interleaved = true;
        await cells.execute(concurrentRecord);
      }
      await store.append(...args);
    },
  });

  assert.deepEqual(await staleCells.execute(record), { id: record.id });
  const view = await openTable(cells, path);
  const [field] = view.fields;
  assert.ok(field);
  assert.deepEqual(view.records, [
    { id: concurrentRecord.id, values: { [field.id]: "Jo" } },
    { id: record.id, values: { [field.id]: "Sam" } },
  ]);
  assert.equal((await store.read(databaseStream(path))).version, 4n);
});

test("reading through a fresh application preserves the full Table without appending events", async () => {
  const { store, cells, path, record } = await prepareRoster();
  await cells.execute(record);
  const history = await store.read(databaseStream(path));
  assert.equal(history.version, 3n);
  const saved = await openTable(cells, path);
  assert.deepEqual(await openTable(asAccount(store), path), saved);
  assert.deepEqual(await store.read(databaseStream(path)), history);
});

test("a request cannot select the Account or send an invalid parent ID", async () => {
  const { store, cells, path, record } = await prepareRoster();
  const impersonated = { ...record, accountId: "matt" };
  await assert.rejects(cells.execute(impersonated));
  await assert.rejects(cells.query({ type: "OpenTable", ...path, tableId: "Kids" }));
  assert.equal((await store.read(databaseStream(path))).version, 2n);
});

test("the Organization stream contains only its creation after writing two Databases", async () => {
  const { store, cells, path, organization, database, record } = await prepareRoster();
  const second = { ...database, id: randomUUID(), name: "Tenant Directory" };
  await cells.execute(second);
  await cells.execute(record);

  assert.deepEqual(await store.read(organizationStream(path.organizationId)), {
    version: 1n,
    events: [{ type: "OrganizationCreated", data: { id: organization.id, name: organization.name, accountId: "colleen" } }],
  });
  assert.deepEqual((await store.read(databaseStream(path))).events.map(({ type, data }) => [type, "accountId" in data && data.accountId]), [
    ["DatabaseCreated", "colleen"], ["TableCreated", "colleen"], ["RecordAdded", "colleen"],
  ]);
  assert.deepEqual(await store.read(databaseStream({ ...path, databaseId: second.id })), {
    version: 1n,
    events: [{ type: "DatabaseCreated", data: {
      id: second.id, organizationId: path.organizationId, name: "Tenant Directory", accountId: "colleen",
    } }],
  });
});

test("an old mixed stream is rejected with a fresh-store instruction and left intact", async () => {
  const store = openMemoryStore();
  const organizationId = randomUUID();
  await store.append(organizationStream(organizationId), 0n, { type: "OrganizationCreated", data: {
    id: organizationId, name: "Wildflower", accountId: "colleen",
  } });
  await store.append(organizationStream(organizationId), 1n, { type: "DatabaseCreated", data: {
    id: randomUUID(), organizationId, name: "Wildflower Ski Days",
  } } as CellsEvent);
  const before = await store.read(organizationStream(organizationId));

  await assert.rejects(asAccount(store).query({ type: "ListDatabases", organizationId }), /fresh.*store/i);
  assert.deepEqual(await store.read(organizationStream(organizationId)), before);
});

test("competing Databases cannot claim the same Table, Record or Field ID", async () => {
  const { store, cells, path, database, table, record } = await prepareRoster();
  const second = { ...database, id: randomUUID() };
  await cells.execute(second);
  const otherTable = { ...table, id: randomUUID(), databaseId: second.id };
  const competingTable = { ...otherTable, databaseId: path.databaseId };
  const results = await Promise.allSettled([cells.execute(otherTable), asAccount(store).execute(competingTable)]);
  assert.deepEqual(results[0], { status: "fulfilled", value: { id: otherTable.id } });
  assert.ok(results[1]?.status === "rejected" && results[1].reason instanceof ConflictingId);

  const otherPath = { ...path, databaseId: second.id, tableId: otherTable.id };
  await cells.execute(record);
  await assert.rejects(cells.execute({ ...record, ...otherPath }), ConflictingId);
  const [field] = (await openTable(cells, path)).fields;
  assert.ok(field);
  const duplicateField = createCells({ accountId: "colleen", store, newId: () => field.id });
  await assert.rejects(duplicateField.execute({ ...otherTable, id: randomUUID() }), ConflictingId);
  assert.deepEqual((await openTable(cells, otherPath)).records, []);
});

test("a lost Table reply is recovered with its original Field ID only by its administrator", async () => {
  const { store, cells, path, table } = await prepareRoster();
  const command = { ...table, id: randomUUID(), name: "Other Kids" };
  const fieldId = randomUUID();
  const uncertainCells = createCells({ accountId: "colleen", newId: () => fieldId, store: loseReply(store) });

  assert.deepEqual(await uncertainCells.execute(command), { id: command.id });
  await assert.rejects(asAccount(store, "matt").execute(command), Unavailable);
  assert.deepEqual(await cells.execute(command), { id: command.id });
  assert.deepEqual((await openTable(cells, { ...path, tableId: command.id })).fields, [
    { id: fieldId, name: "Name", type: "Text" },
  ]);
  assert.equal((await store.read(databaseStream(path))).version, 3n);
});

test("a Tenant addition advances the Database without changing the Rooms revision", async () => {
  const store = openMemoryStore();
  const preconfiguredOrganization = { id: randomUUID(), name: "NCLT", accountId: "matt" };
  const options = { store, newId: randomUUID, preconfiguredOrganization };
  const cells = createCells({ ...options, accountId: "matt" });
  const outsider = createCells({ ...options, accountId: "colleen" });
  const organizationId = preconfiguredOrganization.id;
  const databaseId = randomUUID();
  const tableId = randomUUID();
  const path = { organizationId, databaseId, tableId };

  assert.deepEqual(await cells.query({ type: "ListOrganizations" }), {
    type: "ListOrganizations", organizations: [{ id: organizationId, name: "NCLT" }],
  });
  await assert.rejects(cells.execute({ type: "CreateOrganization", id: randomUUID(), name: "NCLT" }), Unavailable);
  await cells.execute({ type: "CreateDatabase", id: databaseId, organizationId, name: "606 Arts Space" });
  await cells.execute({ type: "CreateTable", id: tableId, organizationId, databaseId, name: "Rooms" });
  assert.equal((await readTable(store, "matt", path, preconfiguredOrganization)).revision, 2n);

  await cells.execute({ type: "AddRecord", id: randomUUID(), ...path, name: "Metal studio" });
  const rooms = await readTable(store, "matt", path, preconfiguredOrganization);
  assert.equal(rooms.revision, 3n);

  const tenantsId = randomUUID();
  await cells.execute({ type: "CreateTable", id: tenantsId, organizationId, databaseId, name: "Tenants" });
  await cells.execute({ type: "AddRecord", id: randomUUID(), ...path, tableId: tenantsId, name: "Sample Tenant" });
  assert.deepEqual(await readTable(store, "matt", path, preconfiguredOrganization), rooms);
  assert.equal((await store.read(databaseStream(path))).version, 5n);
  assert.deepEqual(await store.read(organizationStream(organizationId)), { version: 0n, events: [] });
  await assert.rejects(openTable(outsider, path), Unavailable);
  await assert.rejects(readTable(store, "colleen", path, preconfiguredOrganization), Unavailable);
});
