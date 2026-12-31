import { approval } from "@cells/application/review";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import { createCells, createPublicationDelivery, publishingStream, Unavailable } from "@cells/application";
import { openPublicationConsumer } from "../src/delivery.js";
import { deliverRows } from "../src/public-repo.js";
import { openMemoryStore } from "@cells/storage/memory";
import { session } from "../../../scripts/test-resources.js";
import { approve, bindings, rooms, waitFor } from "./rooms.js";
import { organization, publicRepoFixture, roomsPath, roomCollection, roomSchema, schemaCollection, type PublicRepoFixture } from "./public-repo.js";

const { organizationId, databaseId } = roomsPath;

async function setup(store = openMemoryStore(), publishing = bindings()) {
  const options = { accountId: "matt", store, newId: randomUUID, preconfiguredOrganization: organization, publishing };
  return { options, store, ...await rooms(createCells(options)) };
}

test("a changed View requires a fresh approval before committing", async () => {
  const f = await setup();
  const original = await f.preview();
  await f.add("Gallery");
  const stale = await f.cells.publishView(approval(original));
  assert.equal(stale.type, "ReviewRequired");
  assert.equal(stale.preview.recordCount, 1);
  assert.equal((await f.status()).phase, "Private");
});

test("a matching lost-reply retry survives later Rooms; wrong Field, path or Account cannot approve", async () => {
  const f = await setup();
  const current = await f.preview();
  assert.equal(current.recordCount, 0);
  const command = approval(current);
  await assert.rejects(f.cells.publishView({ ...command, fieldId: randomUUID() }), Unavailable);
  await assert.rejects(f.cells.publishView({ ...command, databaseId: randomUUID() }), Unavailable);
  assert.equal((await f.cells.publishView(command)).type, "ViewMadePublic");
  await f.add("Gallery");
  assert.equal((await f.cells.publishView(command)).type, "ViewMadePublic");
  const unrelated = createCells({ ...f.options, accountId: "clara" });
  await assert.rejects(unrelated.publishView(command), Unavailable);
  await assert.rejects(unrelated.query({ type: "GetPublicationStatus", ...roomsPath }), Unavailable);
  const otherDestination = { ...f.options.publishing.destination, collection: "social.cells.nclt.views.wrong" };
  const wrongDestination = createCells({ ...f.options, publishing: bindings(otherDestination) });
  await assert.rejects(wrongDestination.publishView(command), Unavailable);
  const streams = await f.store.listStreams("Publishing-");
  assert.equal(streams.length, 1);
  assert.deepEqual((await f.store.read(streams[0]!)).events.map(({ type }) => type), ["ViewMadePublic"]);
});

test("an older review resolves a publication already approved for the same View", async () => {
  const f = await setup();
  await f.add("Gallery");
  const original = await f.preview();
  await f.add("Pottery studio");
  const approved = await approve(f);
  await f.add("Wood studio");

  assert.equal((await f.cells.publishView({ ...approved, revision: original.revision })).type, "ViewMadePublic");
  assert.equal((await f.status()).initialRevision, approved.revision);
  assert.deepEqual((await f.store.read(publishingStream(roomsPath))).events.map(({ type }) => type), ["ViewMadePublic"]);
});

test("the independent reader preserves string Names and sorts by stable keys over public HTTP pages", async () => {
  await using repo = await session(publicRepoFixture());
  repo.put(schemaCollection, roomCollection, roomSchema);
  repo.put(roomCollection, "b07", { $type: roomCollection, name: "Studio: North" });
  repo.put(roomCollection, "a77", { $type: roomCollection, name: "007" });
  await assert.rejects(repo.yaml(), /Invalid public View/);
  repo.putView();
  const yaml = '- id: "a77"\n  name: "007"\n- id: "b07"\n  name: "Studio: North"\n';
  assert.equal(await repo.yaml(), yaml);
  repo.controls.incomplete = true;
  await assert.rejects(repo.yaml(), (error: { stdout?: string }) => error.stdout === "");
});

test("the independent reader rejects a malformed schema and incompatible records", async () => {
  await using repo = await session(publicRepoFixture());
  await assert.rejects(repo.yaml());
  repo.putView();
  repo.put(schemaCollection, roomCollection, { ...roomSchema, lexicon: 2 });
  await assert.rejects(repo.yaml());
  repo.put(schemaCollection, roomCollection, roomSchema);
  repo.put(roomCollection, "a", { $type: roomCollection, name: "Gallery", tenant: true });
  await assert.rejects(repo.yaml());
});

async function withDelivery(repo: PublicRepoFixture) {
  const f = await setup(openMemoryStore(), bindings(repo.destination));
  const start = () => session(Promise.resolve(openPublicationConsumer({ ...f.options, writeFetch: repo.writeFetch })));
  return { ...f, start };
}

test("a Room saved during delivery remains pending until a second revision is verified", async () => {
  await using repo = await session(publicRepoFixture());
  const f = await withDelivery(repo);
  await f.add("Gallery");
  const gate = Promise.withResolvers<void>();
  const writing = Promise.withResolvers<void>();
  repo.controls.beforeWrite = async () => {
    writing.resolve();
    await gate.promise;
  };
  await using delivery = await f.start();
  try {
    await approve(f);
    delivery.notify();
    await Promise.race([writing.promise, setTimeout(4_000, undefined, { ref: false }).then(() => assert.fail("First delivery did not begin"))]);
    await f.add("Pottery studio");
    delivery.notify();
  } finally {
    gate.resolve();
  }
  await delivery.whenCaughtUp();
  assert.equal((await f.status()).phase, "Published");
  const [stream] = await f.store.listStreams("Publishing-");
  const history = (await f.store.read(stream!)).events;
  assert.deepEqual(history.map(({ type }) => type), ["ViewMadePublic", "PublicationCompleted", "PublicationCompleted"]);
  assert.match(await repo.yaml(), /Pottery studio/);
});

test("a binding changed while Matt reviews a private View requires confirmation of the new destination", async () => {
  const f = await setup();
  const command = approval(await f.preview());
  const replacement = { ...command.destination, collection: "social.cells.nclt.views.updated" };
  const host = createCells({ ...f.options, publishing: bindings(replacement) });
  const result = await host.publishView(command);
  assert.equal(result.type, "ReviewRequired");
  assert.deepEqual(result.preview.destination, replacement);
  assert.deepEqual(await f.store.listStreams("Publishing-"), []);
});

test("delivery knows Names from the approved revision onward and excludes private spellings", async () => {
  const f = await setup();
  const { id } = await f.add("Studio under review");
  await f.edit(id, "Metal studio");
  await approve(f);
  await f.edit(id, "Metal workshop");
  await f.edit(id, "Metal fabrication");

  const work = await createPublicationDelivery(f.options).outstanding();
  assert.deepEqual(work?.rows, [{ id, name: "Metal fabrication", earlierNames: new Set(["Metal studio", "Metal workshop"]) }]);
});

test("a lost public correction reply recovers by anonymous reads without repeating the write", async () => {
  await using repo = await session(publicRepoFixture());
  const deliver = (name: string, earlierNames = new Set<string>()) => deliverRows(
    roomsPath, repo.destination, [{ id: "room", name, earlierNames }], repo.writeFetch, AbortSignal.timeout(4_000), { name: "Rooms", publisher: "NCLT" },
  );
  await deliver("Gallery");
  const before = await repo.yaml();
  const writes = repo.controls.writeRequests;

  repo.controls.loseReply = true;
  await assert.rejects(deliver("", new Set(["Gallery"])));
  assert.equal(await repo.yaml(), before.replace('name: "Gallery"', 'name: ""'));
  await deliver("", new Set(["Gallery"]));
  assert.equal(repo.controls.writeRequests, writes + 1);
});

test("an older correction cannot overwrite a newer Name committed after its public read", async () => {
  await using repo = await session(publicRepoFixture());
  const deliver = (name: string, earlierNames = new Set<string>()) => deliverRows(
    roomsPath, repo.destination, [{ id: "room", name, earlierNames }], repo.writeFetch, AbortSignal.timeout(4_000), { name: "Rooms", publisher: "NCLT" },
  );
  await deliver("Metal studio");
  const before = await repo.yaml();
  const earlierNames = new Set(["Metal studio"]);
  repo.controls.beforeWrite = async () => {
    repo.controls.beforeWrite = undefined;
    await deliver("Metal fabrication", earlierNames);
  };

  await assert.rejects(deliver("Metal workshop", earlierNames), /write failed \(400\)/);
  const after = before.replace('name: "Metal studio"', 'name: "Metal fabrication"');
  assert.equal(await repo.yaml(), after);

  await assert.rejects(deliver("Metal workshop", earlierNames), /Unexpected content/);
  assert.equal(await repo.yaml(), after);
});

test("only advancing, relevant confirmations at the approved destination append completion events", async () => {
  const f = await setup();
  await f.add("Gallery");
  const approved = await approve(f);
  const { recordPublication } = createPublicationDelivery(f.options);
  const confirm = (revision: string, destination = approved.destination) =>
    recordPublication({ type: "RecordPublication", destination, revision });
  await assert.rejects(confirm("2"), Unavailable);
  await assert.rejects(confirm("4"), Unavailable);
  await assert.rejects(confirm("3", { ...approved.destination, collection: "social.cells.nclt.views.other" }), Unavailable);
  await confirm("3");
  await confirm("3");
  const other = randomUUID();
  await f.cells.execute({ type: "CreateTable", organizationId, databaseId, id: other, name: "Tenants" });
  await f.cells.execute({ type: "AddRecord", ...roomsPath, tableId: other, id: randomUUID(), name: "Example Arts Society" });
  await f.add("Pottery studio");
  await assert.rejects(confirm("5"), Unavailable);
  await confirm("6");
  await confirm("3");
  assert.deepEqual((await f.store.read(publishingStream(roomsPath))).events.slice(1).map(({ data }) =>
    "revision" in data ? data.revision : undefined), ["3", "6"]);
  assert.equal((await f.status()).completedRevision, "6");
});

test("a lost public reply is recovered by anonymous reads, and confirmed history replays without writes", async () => {
  await using repo = await session(publicRepoFixture());
  const f = await withDelivery(repo);
  await f.add("Gallery");
  await approve(f);
  assert.equal(repo.controls.writeRequests, 0, "Application replay performs no public I/O");

  repo.controls.loseReply = true;
  {
    await using delivery = await f.start();
    await delivery.whenCaughtUp();
    assert.equal((await f.status()).phase, "Published");
    assert.equal(repo.controls.writeRequests, 3, "One create per schema, View and Room despite the lost reply");
    assert.match(await repo.yaml(), /Gallery/);
  }

  await using reopened = await f.start();
  await reopened.whenCaughtUp();
  assert.equal(repo.controls.writeRequests, 3);
  assert.equal((await f.store.read(publishingStream(roomsPath))).events.length, 2);
});

test("restarting after public writes but before verification records one completion without more creates", async () => {
  await using repo = await session(publicRepoFixture());
  const f = await withDelivery(repo);
  await f.add("Gallery");
  await f.add("Pottery studio");
  const approved = await approve(f);
  repo.controls.incomplete = true;
  {
    await using delivery = await f.start();
    await waitFor(async () => delivery.retrying());
    assert.equal(repo.controls.writeRequests, 3, "The Lexicon and both Rooms were created");
    assert.deepEqual((await f.store.read(publishingStream(roomsPath))).events.map(({ type }) => type), ["ViewMadePublic"]);
  }

  repo.controls.incomplete = false;
  await using reopened = await f.start();
  await reopened.whenCaughtUp();
  const history = (await f.store.read(publishingStream(roomsPath))).events;
  assert.deepEqual(history.map(({ type }) => type), ["ViewMadePublic", "PublicationCompleted"]);
  assert.equal((await f.status()).completedRevision, approved.revision);
  assert.equal(repo.controls.writeRequests, 4);
});

test("unexpected or partially readable public records cannot advance progress", async () => {
  await using repo = await session(publicRepoFixture());
  const f = await withDelivery(repo);
  await f.add("Gallery");
  await f.add("Pottery studio");
  await approve(f);
  repo.controls.incomplete = true;
  {
    await using delivery = await f.start();
    await waitFor(async () => delivery.retrying());
    assert.equal(repo.controls.writeRequests, 3, "The partial read failed after the Lexicon and two Rooms were created");
    assert.equal((await f.status()).completedRevision, null);
  }

  repo.put(roomCollection, "unexpected", { $type: roomCollection, name: "Unexpected Room" });
  repo.controls.incomplete = false;
  await using reopened = await f.start();
  await waitFor(async () => reopened.retrying());
  assert.equal(repo.controls.writeRequests, 3, "Unexpected public records are left intact");
  assert.equal((await f.status()).completedRevision, null);
});

test("empty and one-Room previews state the count and the effect on future Rooms", async () => {
  const f = await setup();
  const empty = await f.preview();
  assert.match(empty.message, /no records yet/);
  assert.match(empty.message, /read and copy the Names of records you add later/);
  await f.add("Gallery");
  const one = await f.preview();
  assert.match(one.message, /read and copy the Name of the one record/);
  assert.match(one.message, /Names of records you add later/);
});

test("competing confirmations recover a committed approval whose reply was lost", async () => {
  const committed = openMemoryStore();
  const store = {
    ...committed,
    async append(...args: Parameters<typeof committed.append>) {
      await committed.append(...args);
      if (args[2].type === "ViewMadePublic") throw new Error("Lost reply");
    },
  };
  const f = await setup(store);
  const command = approval(await f.preview());
  const confirm = () => f.cells.publishView(command);
  assert.deepEqual(await Promise.all([confirm(), confirm()]), [{ type: "ViewMadePublic" }, { type: "ViewMadePublic" }]);
  assert.deepEqual((await store.read(publishingStream(roomsPath))).events.map(({ type }) => type), ["ViewMadePublic"]);
});

test("the public View identifies its publisher and Collection without exposing the Database", async () => {
  await using repo = await session(publicRepoFixture());
  const f = await withDelivery(repo);
  await approve(f);
  await using delivery = await f.start();
  await delivery.whenCaughtUp();
  const result = await repo.readEndpoint("com.atproto.repo.listRecords", { collection: "social.cells.view" });
  const { records } = await result.json();
  const lexicon = JSON.parse(await readFile(new URL("../../../lexicons/social.cells.view.json", import.meta.url), "utf8"));
  const { $type, ...fields } = records[0].value;
  assert.equal($type, lexicon.id);
  const { required, properties } = lexicon.defs.main.record;
  assert.deepEqual(Object.keys(fields).sort(), required.slice().sort());
  for (const key of required) assert.equal(typeof records[0].value[key], properties[key].type);
  assert.deepEqual(records.map((record: {value: object}) => record.value),
    [{ $type: "social.cells.view", publisher: "NCLT", name: "Rooms", collection: roomCollection }]);
});
