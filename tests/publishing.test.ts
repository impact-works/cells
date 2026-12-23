import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { openCells } from "@cells/local";
import { setTimeout } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import { createCells, createPublicationDelivery, publishingStream, Unavailable } from "@cells/application";
import { openPublicationConsumer } from "../packages/local/src/delivery.js";
import { openMemoryStore } from "../packages/local/src/memory.js";
import { organization, publicRepoFixture, roomsPath, roomCollection, roomSchema, schemaCollection, type PublicRepoFixture } from "./support/public-repo.js";

const { organizationId, databaseId, tableId } = roomsPath;
const bindings = (destination = { origin: "http://127.0.0.1:7890", repo: "did:plc:abcdefghijklmnopqrstuvwx", collection: roomCollection }) =>
  ({ path: roomsPath, destination });

async function setup(store = openMemoryStore(), publishing = bindings()) {
  const options = { accountId: "matt", store, newId: randomUUID, preconfiguredOrganization: organization, publishing };
  const cells = createCells(options);
  await cells.execute({ type: "CreateDatabase", organizationId, id: databaseId, name: "606 Arts Space" });
  await cells.execute({ type: "CreateTable", organizationId, databaseId, id: tableId, name: "Rooms" });
  return {
    options, cells, store,
    add: (name: string) => cells.execute({ type: "AddRecord", ...roomsPath, id: randomUUID(), name }),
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

test("a changed View requires a fresh approval before committing", async () => {
  const f = await setup();
  const original = await f.preview();
  await f.add("Gallery");
  const stale = await f.cells.publishView({ type: "PublishView", ...roomsPath, fieldId: original.field.id, revision: original.revision, destination: original.destination });
  assert.equal(stale.type, "ReviewRequired");
  assert.equal(stale.preview.recordCount, 1);
  assert.equal((await f.status()).phase, "Private");
});

test("a matching lost-reply retry survives later Rooms; wrong Field, path or Account cannot approve", async () => {
  const f = await setup();
  const current = await f.preview();
  assert.equal(current.recordCount, 0);
  const approve = { type: "PublishView" as const, ...roomsPath, fieldId: current.field.id, revision: current.revision, destination: current.destination };
  await assert.rejects(f.cells.publishView({ ...approve, fieldId: randomUUID() }), Unavailable);
  await assert.rejects(f.cells.publishView({ ...approve, databaseId: randomUUID() }), Unavailable);
  assert.equal((await f.cells.publishView(approve)).type, "ViewMadePublic");
  await f.add("Gallery");
  assert.equal((await f.cells.publishView(approve)).type, "ViewMadePublic");
  const unrelated = createCells({ ...f.options, accountId: "colleen" });
  await assert.rejects(unrelated.publishView(approve), Unavailable);
  await assert.rejects(unrelated.query({ type: "GetPublicationStatus", ...roomsPath }), Unavailable);
  const otherDestination = { ...f.options.publishing.destination, collection: "test.nclt.wrong" };
  const wrongDestination = createCells({ ...f.options, publishing: bindings(otherDestination) });
  await assert.rejects(wrongDestination.publishView(approve), Unavailable);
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

test("the independent reader preserves string Names and sorts by stable keys over public HTTP pages", async (t) => {
  const repo = await publicRepoFixture();
  t.after(() => repo.close());
  repo.put(schemaCollection, roomCollection, roomSchema);
  repo.put(roomCollection, "b07", { $type: roomCollection, name: "Studio: North" });
  repo.put(roomCollection, "a77", { $type: roomCollection, name: "007" });
  const yaml = '- id: "a77"\n  name: "007"\n- id: "b07"\n  name: "Studio: North"\n';
  assert.equal(await repo.yaml(), yaml);
  repo.controls.incomplete = true;
  await assert.rejects(repo.yaml(), (error: { stdout?: string }) => error.stdout === "");
});

test("the independent reader rejects a malformed schema and incompatible records", async (t) => {
  const repo = await publicRepoFixture();
  t.after(() => repo.close());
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

test("a Room saved during delivery remains pending until a second revision is verified", async (t) => {
  const repo = await publicRepoFixture();
  const f = await setup(openMemoryStore(), bindings(repo.destination));
  await f.add("Gallery");
  const gate = Promise.withResolvers<void>();
  let delivery: Awaited<ReturnType<typeof openPublicationConsumer>> | undefined;
  t.after(async () => {
    gate.resolve();
    await delivery?.close();
    await repo.close();
  });
  const writing = Promise.withResolvers<void>();
  repo.controls.beforeWrite = async () => {
    writing.resolve();
    await gate.promise;
  };
  delivery = await openPublicationConsumer({
    ...f.options, writeFetch: repo.writeFetch,
  });
  const preview = await f.preview();
  await f.cells.publishView({ type: "PublishView", ...roomsPath, fieldId: preview.field.id, revision: preview.revision, destination: preview.destination });
  delivery.notify();
  await Promise.race([writing.promise, setTimeout(4_000, undefined, { ref: false }).then(() => assert.fail("First delivery did not begin"))]);
  await f.add("Pottery studio");
  delivery.notify();
  gate.resolve();
  await waitFor(async () => (await f.status()).phase === "Published");
  const [stream] = await f.store.listStreams("Publishing-");
  const history = (await f.store.read(stream!)).events;
  assert.deepEqual(history.map(({ type }) => type), ["ViewMadePublic", "PublicationCompleted", "PublicationCompleted"]);
  assert.match(await repo.yaml(), /Pottery studio/);
});

async function approve(f: Awaited<ReturnType<typeof setup>>) {
  const { field, revision, destination } = await f.preview();
  const command = { type: "PublishView" as const, ...roomsPath, fieldId: field.id, revision, destination };
  assert.equal((await f.cells.publishView(command)).type, "ViewMadePublic");
  return command;
}

test("a binding changed while Matt reviews a private View requires confirmation of the new destination", async () => {
  const f = await setup();
  const { field, revision, destination } = await f.preview();
  const replacement = { ...destination, collection: "test.nclt.updated" };
  const host = createCells({ ...f.options, publishing: bindings(replacement) });
  const result = await host.publishView({ type: "PublishView", ...roomsPath, fieldId: field.id, revision, destination });
  assert.equal(result.type, "ReviewRequired");
  assert.deepEqual(result.preview.destination, replacement);
  assert.deepEqual(await f.store.listStreams("Publishing-"), []);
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

test("a lost public reply is recovered by anonymous reads, and confirmed history replays without writes", async (t) => {
  const repo = await publicRepoFixture();
  const f = await setup(openMemoryStore(), bindings(repo.destination));
  let delivery: Awaited<ReturnType<typeof openPublicationConsumer>> | undefined;
  t.after(async () => {
    await delivery?.close();
    await repo.close();
  });
  await f.add("Gallery");
  await approve(f);
  assert.equal(repo.controls.writeRequests, 0, "Application replay performs no public I/O");

  repo.controls.loseReply = true;
  delivery = await openPublicationConsumer({ ...f.options, writeFetch: repo.writeFetch });
  await waitFor(async () => (await f.status()).phase === "Published");
  assert.equal(repo.controls.writeRequests, 2, "One create per schema and Room despite the lost reply");
  assert.match(await repo.yaml(), /Gallery/);

  await delivery.close();
  delivery = await openPublicationConsumer({ ...f.options, writeFetch: repo.writeFetch });
  await delivery.whenCaughtUp();
  assert.equal(repo.controls.writeRequests, 2);
  assert.equal((await f.store.read(publishingStream(roomsPath))).events.length, 2);
});

test("restarting after public writes but before verification records one completion without more creates", async (t) => {
  const repo = await publicRepoFixture();
  const f = await setup(openMemoryStore(), bindings(repo.destination));
  let delivery: Awaited<ReturnType<typeof openPublicationConsumer>> | undefined;
  t.after(async () => {
    await delivery?.close();
    await repo.close();
  });
  await f.add("Gallery");
  await f.add("Pottery studio");
  const approved = await approve(f);
  repo.controls.incomplete = true;
  delivery = await openPublicationConsumer({ ...f.options, writeFetch: repo.writeFetch });
  await waitFor(async () => delivery!.retrying());
  assert.equal(repo.controls.writeRequests, 3, "The Lexicon and both Rooms were created");
  const stream = publishingStream(roomsPath);
  assert.deepEqual((await f.store.read(stream)).events.map(({ type }) => type), ["ViewMadePublic"]);

  await delivery.close();
  repo.controls.incomplete = false;
  delivery = await openPublicationConsumer({ ...f.options, writeFetch: repo.writeFetch });
  await delivery.whenCaughtUp();
  const history = (await f.store.read(stream)).events;
  assert.deepEqual(history.map(({ type }) => type), ["ViewMadePublic", "PublicationCompleted"]);
  assert.equal((await f.status()).completedRevision, approved.revision);
  assert.equal(repo.controls.writeRequests, 3);
});

test("unexpected or partially readable public records cannot advance progress", async (t) => {
  const repo = await publicRepoFixture();
  const f = await setup(openMemoryStore(), bindings(repo.destination));
  let delivery: Awaited<ReturnType<typeof openPublicationConsumer>> | undefined;
  t.after(async () => {
    await delivery?.close();
    await repo.close();
  });
  await f.add("Gallery");
  await f.add("Pottery studio");
  await approve(f);
  repo.controls.incomplete = true;
  delivery = await openPublicationConsumer({ ...f.options, writeFetch: repo.writeFetch });
  await waitFor(async () => delivery!.retrying());
  assert.equal(repo.controls.writeRequests, 3, "The partial read failed after the Lexicon and two Rooms were created");
  assert.equal((await f.status()).completedRevision, null);

  repo.put(roomCollection, "unexpected", { $type: roomCollection, name: "Unexpected Room" });
  repo.controls.incomplete = false;
  await delivery.close();
  delivery = await openPublicationConsumer({ ...f.options, writeFetch: repo.writeFetch });
  await waitFor(async () => delivery!.retrying());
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
  const { field, revision, destination } = await f.preview();
  const confirm = () => f.cells.publishView({ type: "PublishView", ...roomsPath, fieldId: field.id, revision, destination });
  assert.deepEqual(await Promise.all([confirm(), confirm()]), [{ type: "ViewMadePublic" }, { type: "ViewMadePublic" }]);
  assert.deepEqual((await store.read(publishingStream(roomsPath))).events.map(({ type }) => type), ["ViewMadePublic"]);
});

async function approveHostedPublication(t: TestContext, repo: PublicRepoFixture, {
  configured = organization, path = roomsPath, writeFetch = repo.writeFetch,
} = {}) {
  let cells: Awaited<ReturnType<typeof openCells>> | undefined;
  t.after(async () => {
    await cells?.close();
    await repo.close();
  });
  const host = cells = await openCells({
    accountId: "matt", preconfiguredOrganization: configured,
    publishing: { path, destination: repo.destination, writeFetch },
  });
  await host.execute({ type: "CreateDatabase", organizationId, id: databaseId, name: "606 Arts Space" });
  await host.execute({ type: "CreateTable", organizationId, databaseId, id: tableId, name: "Rooms" });
  await host.execute({ type: "AddRecord", ...roomsPath, id: randomUUID(), name: "Gallery" });
  const preview = await host.query({ type: "PreviewPublication", ...roomsPath });
  assert.equal(preview.type, "PreviewPublication");
  assert.equal((await host.publishView({
    type: "PublishView", ...preview.path, revision: preview.revision, fieldId: preview.field.id, destination: preview.destination,
  })).type, "ViewMadePublic");
  return {
    addRoom: (name: string) => host.execute({ type: "AddRecord", ...roomsPath, id: randomUUID(), name }),
    async status() {
      const status = await host.query({ type: "GetPublicationStatus", ...roomsPath });
      assert.equal(status.type, "GetPublicationStatus");
      return status;
    },
  };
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
  const { status, addRoom } = await approveHostedPublication(t, repo, {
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
  await addRoom("Pottery studio");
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
