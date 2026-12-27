import { approval } from "@cells/application/review";
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { openCells, openCellsOnStore } from "@cells/local";
import { setTimeout } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import { createCells, createPublicationDelivery, publishingStream, Unavailable, type Cells } from "@cells/application";
import { openPublicationConsumer } from "../packages/local/src/delivery.js";
import { deliverRooms } from "../packages/local/src/public-repo.js";
import { openMemoryStore } from "../packages/local/src/memory.js";
import { session } from "./support/resources.js";
import { organization, publicRepoFixture, roomsPath, roomCollection, roomSchema, schemaCollection, type PublicRepoFixture } from "./support/public-repo.js";

const { organizationId, databaseId, tableId } = roomsPath;
const bindings = (destination = { origin: "http://127.0.0.1:7890", repo: "did:plc:abcdefghijklmnopqrstuvwx", collection: roomCollection }) =>
  ({ path: roomsPath, destination });

async function setup(store = openMemoryStore(), publishing = bindings()) {
  const options = { accountId: "matt", store, newId: randomUUID, preconfiguredOrganization: organization, publishing };
  return { options, store, ...await rooms(createCells(options)) };
}

async function rooms(cells: Cells) {
  await cells.execute({ type: "CreateDatabase", organizationId, id: databaseId, name: "606 Arts Space" });
  await cells.execute({ type: "CreateTable", organizationId, databaseId, id: tableId, name: "Rooms" });
  return {
    cells,
    add: (name: string) => cells.execute({ type: "AddRecord", ...roomsPath, id: randomUUID(), name }),
    async edit(recordId: string, value: string) {
      const view = await cells.query({ type: "OpenTable", ...roomsPath });
      assert.equal(view.type, "OpenTable");
      await cells.execute({ type: "EditCell", ...roomsPath, id: randomUUID(),
        recordId, fieldId: view.fields[0]!.id, value });
    },
    async preview() {
      const preview = await cells.query({ type: "PreviewPublication", ...roomsPath });
      assert.equal(preview.type, "PreviewPublication", "An administrator can review the configured View");
      return preview;
    },
    async status() {
      const status = await cells.query({ type: "GetPublicationStatus", ...roomsPath });
      assert.equal(status.type, "GetPublicationStatus");
      return status;
    },
  };
}

async function approve(f: Awaited<ReturnType<typeof rooms>>) {
  const command = approval(await f.preview());
  assert.equal((await f.cells.publishView(command)).type, "ViewMadePublic");
  return command;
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
  const unrelated = createCells({ ...f.options, accountId: "colleen" });
  await assert.rejects(unrelated.publishView(command), Unavailable);
  await assert.rejects(unrelated.query({ type: "GetPublicationStatus", ...roomsPath }), Unavailable);
  const otherDestination = { ...f.options.publishing.destination, collection: "test.nclt.wrong" };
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
  const yaml = '- id: "a77"\n  name: "007"\n- id: "b07"\n  name: "Studio: North"\n';
  assert.equal(await repo.yaml(), yaml);
  repo.controls.incomplete = true;
  await assert.rejects(repo.yaml(), (error: { stdout?: string }) => error.stdout === "");
});

test("the independent reader rejects a malformed schema and incompatible records", async () => {
  await using repo = await session(publicRepoFixture());
  await assert.rejects(repo.yaml());
  repo.put(schemaCollection, roomCollection, { ...roomSchema, lexicon: 2 });
  await assert.rejects(repo.yaml());
  repo.put(schemaCollection, roomCollection, roomSchema);
  repo.put(roomCollection, "a", { $type: roomCollection, name: "Gallery", tenant: true });
  await assert.rejects(repo.yaml());
});

async function waitFor(predicate: () => Promise<boolean>) {
  for (let count = 0; count < 160; ++count) {
    if (await predicate()) return;
    await setTimeout(25);
  }
  assert.fail("Publication did not reach the expected state");
}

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
  const replacement = { ...command.destination, collection: "test.nclt.updated" };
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
  assert.deepEqual(work?.rooms, [{ id, name: "Metal fabrication", earlierNames: new Set(["Metal studio", "Metal workshop"]) }]);
});

test("a lost public correction reply recovers by anonymous reads without repeating the write", async () => {
  await using repo = await session(publicRepoFixture());
  const deliver = (name: string, earlierNames = new Set<string>()) => deliverRooms(
    roomsPath, repo.destination, [{ id: "room", name, earlierNames }], repo.writeFetch, AbortSignal.timeout(4_000),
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
  const deliver = (name: string, earlierNames = new Set<string>()) => deliverRooms(
    roomsPath, repo.destination, [{ id: "room", name, earlierNames }], repo.writeFetch, AbortSignal.timeout(4_000),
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
  await assert.rejects(confirm("3", { ...approved.destination, collection: "test.nclt.other" }), Unavailable);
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
    assert.equal(repo.controls.writeRequests, 2, "One create per schema and Room despite the lost reply");
    assert.match(await repo.yaml(), /Gallery/);
  }

  await using reopened = await f.start();
  await reopened.whenCaughtUp();
  assert.equal(repo.controls.writeRequests, 2);
  assert.equal((await f.store.read(publishingStream(roomsPath))).events.length, 2);
});

test("delivery finds a committed Room after the append reply and recovery read fail", async () => {
  await using repo = await session(publicRepoFixture());
  const store = openMemoryStore();
  const lostReply = new Error("Lost append reply");
  let dropReply = false;
  let unreachable = false;
  await using host = await session(openCellsOnStore({
    ...store,
    async append(...args) {
      await store.append(...args);
      if (dropReply && args[2].type === "RecordAdded") {
        unreachable = true;
        throw lostReply;
      }
    },
    async read(stream) {
      if (unreachable) throw new Error("Storage unreachable");
      return store.read(stream);
    },
    async close() {},
  }, {
    accountId: "matt", preconfiguredOrganization: organization,
    publishing: { ...bindings(repo.destination), writeFetch: repo.writeFetch },
  }));
  const f = await rooms(host);
  await f.add("Gallery");
  await approve(f);
  await waitFor(async () => (await f.status()).phase === "Published");

  dropReply = true;
  await assert.rejects(f.add("Pottery studio"), (error) => error === lostReply);
  unreachable = false;
  await waitFor(async () => (await f.status()).phase === "Published");
  assert.match(await repo.yaml(), /Pottery studio/);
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
  assert.equal(repo.controls.writeRequests, 3);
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

test("a personal AT Protocol connection cannot be promoted to a public publishing host", async () => {
  const publishing = bindings();
  const mustNotConnect: typeof fetch = async () => assert.fail("An invalid host must fail before I/O");
  await assert.rejects(openCells({
    accountId: "matt", preconfiguredOrganization: organization,
    atproto: {
      pds: publishing.destination.origin, repo: publishing.destination.repo,
      space: `at:space/${publishing.destination.repo}/demo`, collection: "dev.cells.event", authenticatedFetch: mustNotConnect,
    },
    publishing: { ...publishing, writeFetch: mustNotConnect },
  }), /requires a Group Host configuration/);
});

test("empty and one-Room previews state the count and the effect on future Rooms", async () => {
  const f = await setup();
  const empty = await f.preview();
  assert.match(empty.message, /no Rooms yet/);
  assert.match(empty.message, /read and copy the Names of Rooms you add later/);
  await f.add("Gallery");
  const one = await f.preview();
  assert.match(one.message, /read and copy the Name of the one Room/);
  assert.match(one.message, /Names of Rooms you add later/);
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

async function approveHostedPublication(t: TestContext, repo: PublicRepoFixture, {
  configured = organization, path = roomsPath, writeFetch = repo.writeFetch,
} = {}) {
  const resources = new AsyncDisposableStack();
  t.after(() => resources.disposeAsync());
  resources.defer(() => repo.close());
  const host = await openCells({
    accountId: "matt", preconfiguredOrganization: configured,
    publishing: { path, destination: repo.destination, writeFetch },
  });
  resources.defer(() => host.close());
  const f = await rooms(host);
  await f.add("Gallery");
  await approve(f);
  return f;
}

test("mixed-case host configuration publishes and verifies the canonical Rooms View", async (t) => {
  const repo = await publicRepoFixture();
  const { status } = await approveHostedPublication(t, repo, {
    configured: { ...organization, id: organizationId.toUpperCase() },
    path: { organizationId, databaseId: databaseId.toUpperCase(), tableId: tableId.toUpperCase() },
  });
  await waitFor(async () => (await status()).phase === "Published");
  assert.match(await repo.yaml(), /Gallery/);
});

test("a denied public grant reports one sanitized diagnostic per failure episode", async (t) => {
  const repo = await publicRepoFixture();
  const errors = t.mock.method(console, "error", () => {});
  let denials = 0;
  let denialStatus: 401 | 403 | undefined = 403;
  const { status, add } = await approveHostedPublication(t, repo, {
    async writeFetch(input, init) {
      if (denialStatus === undefined) return repo.writeFetch(input, init);
      denials++;
      return new Response("fictional-private-diagnostic", { status: denialStatus });
    },
  });
  await waitFor(async () => denials >= 2 && (await status()).retrying);
  assert.equal((await status()).completedRevision, null);
  const diagnostic = ["Cells publication could not write to the public repository. Check the Group Host write grant."];
  const reported = () => errors.mock.calls.map(({ arguments: args }) => args);
  assert.deepEqual(reported(), [diagnostic]);

  denialStatus = undefined;
  await waitFor(async () => (await status()).phase === "Published");
  const priorDenials = denials;
  denialStatus = 401;
  await add("Pottery studio");
  await waitFor(async () => denials >= priorDenials + 2 && (await status()).retrying);
  assert.equal((await status()).phase, "Update pending");
  assert.deepEqual(reported(), [diagnostic, diagnostic]);
});

test("temporary public write outages recover without a grant diagnostic", async (t) => {
  const repo = await publicRepoFixture();
  const errors = t.mock.method(console, "error", () => {});
  repo.controls.blocked = true;
  const { status } = await approveHostedPublication(t, repo);
  await waitFor(async () => (await status()).retrying);
  assert.equal((await status()).completedRevision, null);
  repo.controls.blocked = false;
  await waitFor(async () => (await status()).phase === "Published");
  assert.equal(errors.mock.callCount(), 0);
});
