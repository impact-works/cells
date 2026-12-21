import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import {
  Unavailable, createCells, type Cells, type OrganizationStore, type TablePath,
} from "@cells/application";
import { openMemoryStore } from "../packages/local/src/memory.js";

function asAccount(store: OrganizationStore, accountId = "colleen") {
  return createCells({ store, accountId, newId: randomUUID });
}

async function prepareRoster(store: OrganizationStore, padding = "") {
  const cells = asAccount(store);
  const path: TablePath = { organizationId: randomUUID(), databaseId: randomUUID(), tableId: randomUUID() };
  const organization = { type: "CreateOrganization", id: path.organizationId, name: `${padding}Wildflower${padding}` } as const;
  const database = {
    type: "CreateDatabase", id: path.databaseId, organizationId: path.organizationId, name: `${padding}Wildflower Ski Days${padding}`,
  } as const;
  const table = {
    type: "CreateTable", id: path.tableId, organizationId: path.organizationId, databaseId: path.databaseId, name: `${padding}Kids${padding}`,
  } as const;
  const record = { type: "AddRecord", id: randomUUID(), ...path, name: `${padding}Sam${padding}` } as const;
  for (const command of [organization, database, table]) await cells.execute(command);
  return { cells, path, organization, database, table, record };
}

async function openTable(cells: Cells, path: TablePath) {
  const table = await cells.query({ type: "OpenTable", ...path });
  assert.equal(table.type, "OpenTable");
  return table;
}

test("equal names retain distinct identities and preserve nonblank text verbatim", async () => {
  const store = openMemoryStore();
  const { cells, path, organization, database, table, record } = await prepareRoster(store, "  ");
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
  assert.deepEqual(await cells.query({ type: "ListDatabases", organizationId: path.organizationId }), {
    type: "ListDatabases", databases: [
      { id: database.id, name: "  Wildflower Ski Days  " }, { id: sameDatabase.id, name: "  Wildflower Ski Days  " },
    ],
  });
  assert.deepEqual(await cells.query({ type: "ListTables", organizationId: path.organizationId, databaseId: path.databaseId }), {
    type: "ListTables", tables: [{ id: table.id, name: "  Kids  " }, { id: sameTable.id, name: "  Kids  " }],
  });
  const view = await openTable(cells, path);
  const [field] = view.fields;
  assert.ok(field);
  assert.deepEqual(view.records, [record.id, sameRecord.id].map((id) => ({ id, values: { [field.id]: "  Sam  " } })));
});

for (const type of ["CreateOrganization", "CreateDatabase", "CreateTable", "AddRecord"] as const) {
  for (const name of ["", " \t\n\u00a0"]) {
    test(`${type} rejects a ${name ? "whitespace-only" : "zero-length"} Name`, async () => {
      const store = openMemoryStore();
      const { cells, path, organization, database, table, record } = await prepareRoster(store);
      const command = [organization, database, table, record].find((candidate) => candidate.type === type);
      assert.ok(command);
      await assert.rejects(cells.execute({ ...command, id: randomUUID(), name }), { name: "ZodError" });
      assert.equal((await store.read(path.organizationId)).version, 3n);
      assert.deepEqual(await cells.query({ type: "ListOrganizations" }), {
        type: "ListOrganizations", organizations: [{ id: organization.id, name: "Wildflower" }],
      });
    });
  }
}

test("identical creation retries return the original IDs and conflicting reuse fails", async () => {
  const store = openMemoryStore();
  const { cells, path, organization, database, table, record } = await prepareRoster(store);
  await cells.execute(record);
  const saved = await openTable(cells, path);

  for (const command of [organization, database, table, record]) {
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
  assert.equal((await store.read(path.organizationId)).version, 5n);
});

test("UUID case variants preserve one creation intent and resolve the full path", async () => {
  const store = openMemoryStore();
  const cells = asAccount(store);
  const organizationId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const databaseId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const tableId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const recordId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const path = { organizationId, databaseId, tableId };
  const uppercasePath = {
    organizationId: organizationId.toUpperCase(),
    databaseId: databaseId.toUpperCase(),
    tableId: tableId.toUpperCase(),
  };
  const commands = [
    { type: "CreateOrganization", id: organizationId, name: "Wildflower" },
    { type: "CreateDatabase", id: databaseId, organizationId, name: "Wildflower Ski Days" },
    { type: "CreateTable", id: tableId, organizationId, databaseId, name: "Kids" },
    { type: "AddRecord", id: recordId, ...path, name: "Sam" },
  ] as const;
  const uppercaseCommands = [
    { ...commands[0], id: uppercasePath.organizationId },
    { ...commands[1], id: uppercasePath.databaseId, organizationId: uppercasePath.organizationId },
    { ...commands[2], id: uppercasePath.tableId, organizationId: uppercasePath.organizationId, databaseId: uppercasePath.databaseId },
    { ...commands[3], id: recordId.toUpperCase(), ...uppercasePath },
  ] as const;

  for (const command of commands) assert.deepEqual(await cells.execute(command), { id: command.id });
  for (const command of uppercaseCommands) {
    assert.deepEqual(await cells.execute(command), { id: command.id.toLowerCase() });
    await assert.rejects(cells.execute({ ...command, name: "Changed" }), /already used/i);
  }

  const view = await openTable(cells, uppercasePath);
  const [field] = view.fields;
  assert.ok(field);
  assert.deepEqual(view.records, [{ id: recordId, values: { [field.id]: "Sam" } }]);
  assert.deepEqual(await cells.query({ type: "ListOrganizations" }), {
    type: "ListOrganizations", organizations: [{ id: organizationId, name: "Wildflower" }],
  });
  assert.equal((await store.read(organizationId)).version, 4n);
});

test("invalid ancestry is unavailable even for an existing ID and original value", async () => {
  const store = openMemoryStore();
  const { cells, path, database, table, record } = await prepareRoster(store);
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
  assert.equal((await store.read(path.organizationId)).version, 5n);
});

test("Matt cannot read, write or replay a successful command in Wildflower", async () => {
  const store = openMemoryStore();
  const { cells, path, organization, database, table, record } = await prepareRoster(store);
  await cells.execute(record);
  const matt = asAccount(store, "matt");
  const { version: versionBeforeDenial } = await store.read(path.organizationId);
  assert.deepEqual(await matt.query({ type: "ListOrganizations" }), {
    type: "ListOrganizations", organizations: [],
  });

  const missing = await openTable(matt, { ...path, organizationId: randomUUID() }).catch((error: unknown) => error);
  const denied = await openTable(matt, path).catch((error: unknown) => error);
  assert.ok(denied instanceof Unavailable && missing instanceof Unavailable);
  assert.deepEqual({ message: denied.message }, { message: missing.message });
  await assert.rejects(matt.query({ type: "ListDatabases", organizationId: path.organizationId }), Unavailable);
  await assert.rejects(matt.query({ type: "ListTables", organizationId: path.organizationId, databaseId: path.databaseId }), Unavailable);
  for (const command of [organization, database, table, record, { ...record, id: randomUUID() }]) {
    await assert.rejects(matt.execute(command), Unavailable);
  }
  const { version: versionAfterDenial } = await store.read(path.organizationId);
  assert.equal(versionAfterDenial, versionBeforeDenial);
  assert.equal((await openTable(cells, path)).records.length, 1);
});

test("a failed append leaves the saved history unchanged", async () => {
  const store = openMemoryStore();
  const { cells, path, record } = await prepareRoster(store);
  const before = await store.read(path.organizationId);
  const failed = new Error("Write failed");
  const failingCells = asAccount({ ...store, async append() { throw failed; } });
  await assert.rejects(failingCells.execute(record), failed);
  assert.deepEqual(await store.read(path.organizationId), before);
  assert.deepEqual((await openTable(cells, path)).records, []);
});

test("a commit with a lost reply is found by ID and leaves exactly one Sam", async () => {
  const store = openMemoryStore();
  const { cells, path, record } = await prepareRoster(store);
  const uncertainCells = asAccount({
    ...store,
    async append(...args) {
      await store.append(...args);
      throw new Error("Reply lost after commit");
    },
  });

  assert.deepEqual(await uncertainCells.execute(record), { id: record.id });
  assert.deepEqual(await cells.execute(record), { id: record.id });
  const saved = await openTable(cells, path);
  const [field] = saved.fields;
  assert.ok(field);
  assert.deepEqual(saved.records, [{ id: record.id, values: { [field.id]: "Sam" } }]);
  assert.equal((await store.read(path.organizationId)).version, 4n);
});

test("a stale write re-evaluates intent and preserves both valid changes", async () => {
  const store = openMemoryStore();
  const { cells, path, record } = await prepareRoster(store);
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
  assert.equal((await store.read(path.organizationId)).version, 5n);
});

test("reading through a fresh application preserves the full Table without appending events", async () => {
  const store = openMemoryStore();
  const { cells, path, record } = await prepareRoster(store);
  await cells.execute(record);
  const history = await store.read(path.organizationId);
  assert.equal(history.version, 4n);
  const saved = await openTable(cells, path);
  assert.deepEqual(await openTable(asAccount(store), path), saved);
  assert.deepEqual(await store.read(path.organizationId), history);
});

test("a request cannot select the Account or send an invalid parent ID", async () => {
  const store = openMemoryStore();
  const { cells, path, record } = await prepareRoster(store);
  const impersonated = { ...record, accountId: "matt" };
  await assert.rejects(cells.execute(impersonated));
  await assert.rejects(cells.query({ type: "OpenTable", ...path, tableId: "Kids" }));
  assert.equal((await store.read(path.organizationId)).version, 3n);
});
