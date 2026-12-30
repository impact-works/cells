import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { test, type TestContext } from "node:test";
import { createCells, inspectOrganization, Unavailable } from "@cells/application";
import { openMemoryStore } from "@cells/storage/memory";
import { organizations } from "../src/organizations.js";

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
