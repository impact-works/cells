import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { test, type TestContext } from "node:test";
import { createCells, inspectOrganization, Unavailable } from "@cells/application";
import { openMemoryStore } from "@cells/storage/memory";
import { organizations } from "../src/organizations.js";
import { grantFile } from "../src/publications.js";

const clara = { id: randomUUID(), did: "did:plc:clara" };
const bryan = { id: randomUUID(), did: "did:plc:bryan" };
const create = { type: "CreateOrganization" as const, id: randomUUID(), name: "Wildflower" };
const database = { type: "CreateDatabase" as const, id: randomUUID(), organizationId: create.id, name: "Wildflower Ski Days" };
async function directory(t: TestContext) {
  const path = await mkdtemp(tmpdir() + "/cells-setup-");
  t.after(() => rm(path, { recursive: true, force: true }));
  return path;
}

test("one setup survives racing requests, a lost append reply and a new process", async t => {
  const root = await directory(t);
  const store = openMemoryStore();
  let provisions = 0;
  let revoked = false;
  const open = async () => {
    const service = await organizations(root, {
      async setup() { provisions++; return "repo"; },
      async connect() {
        if (revoked) throw new Unavailable();
        return { ...store, async append(...args) { await store.append(...args); throw Error("lost"); } };
      },
    });
    t.after(service.close);
    return (account: typeof clara) => service.forAccount(account, async () => "proof");
  };
  const shared = await open();
  const cells = shared(clara);
  await Promise.all([cells.execute(create), shared(clara).execute(create)]);
  await cells.execute(database);
  await (await open())(clara).execute(create);
  assert.equal(provisions, 1);
  assert.deepEqual(await (await open())(clara).query({ type: "ListTables", organizationId: create.id, databaseId: database.id }),
    { type: "ListTables", databaseName: database.name, tables: [] });
  assert.deepEqual(await inspectOrganization(store), {
    organization: { id: create.id, name: create.name },
    databases: [{ id: database.id, name: database.name, accountId: clara.id, did: clara.did, tables: [] }],
  });
  await assert.rejects(cells.execute({ ...create, name: "Different" }));
  await assert.rejects(shared(bryan).execute(create), Unavailable);
  await assert.rejects(shared(bryan).query({ type: "ListDatabases", organizationId: create.id }), Unavailable);
  revoked = true;
  await assert.rejects(cells.execute(create), Unavailable);
  assert.deepEqual(await cells.query({ type: "ListOrganizations" }), { type: "ListOrganizations", organizations: [] });
});

test("lost creation reply stays incomplete after restart", async t => {
  const root = await directory(t);
  let provisions = 0;
  const open = async () => {
    const service = await organizations(root, {
      async setup() { provisions++; throw Error("lost"); },
      async connect() { throw new Unavailable(); },
    });
    t.after(service.close);
    return service.forAccount(clara, async () => "proof");
  };
  await assert.rejects((await open()).execute({ ...create, name: " " }));
  await assert.rejects((await open()).execute(create));
  await assert.rejects((await open()).execute(create));
  assert.equal(provisions, 1);
  assert.deepEqual(await (await open()).query({ type: "ListOrganizations" }), { type: "ListOrganizations", organizations: [] });
});

test("legacy history identifies an Account without guessing a DID", async () => {
  const store = openMemoryStore();
  const cells = createCells({ store, accountId: clara.id, newId: randomUUID });
  await cells.execute(create);
  await cells.execute(database);
  const result = await inspectOrganization(store);
  assert.equal(result.databases[0]?.accountId, clara.id);
  assert.equal(result.databases[0]?.did, undefined);
});

test("one unreachable Group leaves the healthy Organization available and marks the list incomplete", async t => {
  const root = await directory(t);
  const stores = new Map<string, ReturnType<typeof openMemoryStore>>();
  let offline = "";
  const service = await organizations(root, {
    async setup(file) { stores.set(file, openMemoryStore()); return file; },
    async connect(file) {
      if (offline && file.includes(offline)) throw Error("offline");
      return stores.get(file)!;
    },
  });
  t.after(service.close);
  const cells = service.forAccount(clara, async () => "proof");
  const other = { ...create, id: randomUUID() };
  await cells.execute(create);
  await cells.execute(other);
  offline = create.id;
  assert.deepEqual(await cells.query({ type: "ListOrganizations" }), {
    type: "ListOrganizations", organizations: [{ id: other.id, name: other.name }], incomplete: true,
  });
});

import { approval } from "@cells/application/review";
import { publicRepoFixture } from "@cells/publishing/testing";
import { waitFor } from "@cells/publishing/testing/rooms";

test("Bus stops and Busstops keep separate grants on case-insensitive filesystems", () => {
  const busStops = grantFile("grants", "social.cells.wildflower.views.busStops");
  const busstops = grantFile("grants", "social.cells.wildflower.views.busstops");
  assert.notEqual(busStops.toLowerCase(), busstops.toLowerCase());
});

test("each View needs its own approval and restart resumes a private edit without a session", async t => {
  const root = await directory(t);
  const repo = await publicRepoFixture();
  t.after(repo.close);
  const store = openMemoryStore();
  const grants: string[] = [];
  let refused = false;
  const open = () => organizations(root, {
    origin: repo.destination.origin,
    async setup() { return repo.destination.repo; },
    async connect() { return store; },
    async authorize(_, destination) {
      grants.push(destination.collection);
      if (refused) throw new Unavailable();
    },
    async writer() { return repo.writeFetch; },
  });
  const service = await open();
  t.after(service.close);
  const cells = service.forAccount(clara, async () => "proof");
  await cells.execute(create);
  await cells.execute(database);
  const base = { organizationId: create.id, databaseId: database.id };
  async function table(name: string) {
    const { id: tableId } = await cells.execute({ type: "CreateTable", ...base, id: randomUUID(), name });
    return { ...base, tableId };
  }
  const hills = await table("Hills");
  const stops = await table("Bus stops");
  async function review(path: typeof hills) {
    const preview = await cells.query({ type: "PreviewPublication", ...path });
    assert.equal(preview.type, "PreviewPublication");
    return approval(preview);
  }
  const old = await review(hills);
  const { id: recordId } = await cells.execute({ type: "AddRecord", ...hills, id: randomUUID(), name: "Pine Ridge" });
  assert.equal((await cells.publishView(old)).type, "ReviewRequired");
  await assert.rejects(service.forAccount(bryan).publishView(old), Unavailable);
  assert.equal(grants.length, 0);
  const command = await review(hills);
  const writing = Promise.withResolvers<void>();
  const resume = Promise.withResolvers<void>();
  repo.controls.beforeWrite = () => {
    writing.resolve();
    return resume.promise;
  };
  await cells.publishView(command);
  await writing.promise;
  // A public write can hang without holding up private work.
  try {
    await Promise.race([
      cells.execute({ type: "AddRecord", ...stops, id: randomUUID(), name: "Library" }),
      new Promise((_, reject) => setTimeout(() => reject(new Error("Private edit stalled")), 2000).unref()),
    ]);
  } finally {
    resume.resolve();
  }
  await cells.publishView(command);
  refused = true;
  await assert.rejects(cells.publishView(await review(stops)), Unavailable);
  const status = await cells.query({ type: "GetPublicationStatus", ...stops });
  assert.equal(status.type === "GetPublicationStatus" && status.phase, "Private");
  assert.deepEqual(grants, ["social.cells.wildflower.views.hills", "social.cells.wildflower.views.busStops"]);
  await waitFor(async () => {
    const result = await cells.query({ type: "GetPublicationStatus", ...hills });
    return result.type === "GetPublicationStatus" && !!result.url;
  });
  const path = "/wildflower/views/hills";
  const first = await service.readPublic(path);
  assert.equal(first.rows[0]?.name, "Pine Ridge");
  repo.controls.blocked = true;
  await cells.execute({ type: "EditCell", ...hills, recordId, id: randomUUID(), fieldId: command.fieldId, value: "Pine Summit" });
  assert.deepEqual(await service.readPublic(path), first);
  await service.close();
  repo.controls.blocked = false;
  await using restarted = await open();
  await waitFor(async () => (await restarted.readPublic(path)).rows[0]?.name === "Pine Summit");
  assert.equal((await restarted.readPublic(path)).rows[0]?.id, first.rows[0]?.id);
});

async function interruptedApproval(t: TestContext, outcome: "uncommitted" | "committed" | "reapproved", offline = false) {
  const root = await directory(t);
  const repo = await publicRepoFixture();
  t.after(repo.close);
  const store = openMemoryStore();
  let unreachable = false;
  let interrupted = false;
  const open = () => organizations(root, {
    origin: repo.destination.origin,
    async setup() { return repo.destination.repo; },
    async connect() {
      return {
        ...store,
        async read(stream) {
          if (unreachable) throw Error("Storage unreachable");
          return store.read(stream);
        },
        async append(stream, version, event) {
          if (event.type !== "ViewMadePublic" || interrupted) return store.append(stream, version, event);
          interrupted = true;
          if (outcome === "committed") await store.append(stream, version, event);
          unreachable = offline;
          throw Error("Approval interrupted");
        },
      };
    },
    async authorize(file) { await writeFile(file, "grant", { flag: "wx" }); },
    async discard(file) { await rm(file); },
    async writer(file) {
      await readFile(file);
      return repo.writeFetch;
    },
  });
  const service = await open();
  t.after(service.close);
  const cells = service.forAccount(clara, async () => "proof");
  await cells.execute(create);
  await cells.execute(database);
  const base = { organizationId: create.id, databaseId: database.id };
  const tableId = randomUUID();
  await cells.execute({ type: "CreateTable", ...base, id: tableId, name: "Hills" });
  const preview = await cells.query({ type: "PreviewPublication", ...base, tableId });
  assert.equal(preview.type, "PreviewPublication");
  const failure = assert.rejects(cells.publishView(approval(preview)), /Approval interrupted/);
  if (outcome === "reapproved") await cells.publishView(approval(preview));
  await failure;
  const file = grantFile(root, preview.destination.collection);
  if (!offline) return { service, file };
  await service.close();
  assert.equal(await readFile(file, "utf8"), "grant");
  unreachable = false;
  const restarted = await open();
  t.after(restarted.close);
  return { service: restarted, file };
}

for (const offline of [false, true]) {
  test("an uncommitted approval frees its grant and address " + (offline ? "after restart" : "without a retry"), async t => {
    const { service, file } = await interruptedApproval(t, "uncommitted", offline);
    const cells = service.forAccount(clara);
    const base = { organizationId: create.id, databaseId: database.id };
    const tableId = randomUUID();
    await cells.execute({ type: "CreateTable", ...base, id: tableId, name: "Hills" });
    const preview = await cells.query({ type: "PreviewPublication", ...base, tableId });
    assert.equal(preview.type, "PreviewPublication");
    assert.equal(preview.destination.collection, "social.cells.wildflower.views.hills");
    await assert.rejects(readFile(file), { code: "ENOENT" });
    await assert.rejects(service.readPublic("/wildflower/views/hills"), Unavailable);
  });
}

async function waitForHills(service: Awaited<ReturnType<typeof organizations>>) {
  await waitFor(async () => {
    const view = await service.readPublic("/wildflower/views/hills").catch(() => undefined);
    return view?.name === "Hills";
  });
}

test("a committed approval with a lost reply and failed recovery read publishes on restart", async t => {
  const { service } = await interruptedApproval(t, "committed", true);
  await waitForHills(service);
});

test("a queued reapproval publishes through its own reservation after the first approval fails", async t => {
  const { service } = await interruptedApproval(t, "reapproved");
  await waitForHills(service);
});
