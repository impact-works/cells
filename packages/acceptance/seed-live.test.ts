import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { installation } from "../host/src/installation.js";
import { assistant, testClient } from "./support/assistant.js";
import { signedInCells } from "../host/src/signed-in-cells.js";
import { createJoinAccounts, listenCells } from "@cells/host";
import { verifyLocalCredentials } from "../host/src/identity.js";

test("each seeded local PDS identity signs in with the shared test password", async () => {
  for (const handle of ["admin.test", "bryan.test", "nina.test"]) {
    const person = await verifyLocalCredentials(handle, "test");
    assert.equal(person.handle, handle);
  }
});

test("seed again after a correction and addition preserves both and the original link", async t => {
  const root = await mkdtemp(tmpdir() + "/cells-seed-");
  t.after(() => rm(root, { recursive: true, force: true }));
  process.env.CELLS_DATA_DIR = root;
  delete process.env.CELLS_SYSTEM_OPERATOR_DID;
  const seed = () => promisify(execFile)(process.execPath, ["--import", "tsx", "scripts/seed.ts"]);
  {
    await using empty = await installation();
    assert.equal(empty.operatorDid, (await verifyLocalCredentials("admin.test", "test")).did);
    assert.deepEqual(await empty.identity.forPrincipal({ did: empty.operatorDid }).listSystemInvitations(), []);
    await assert.rejects(seed(), /already running/);
  }
  await seed();
  const path = "/wildflower/views/hills";
  let uri;
  {
    await using app = await installation();
    const first = await app.workspace.readPublic(path);
    uri = first.uri;
    assert.deepEqual(first.rows.map(r => r.name).sort(), ["Cedar Peak", "Pine Ridge", "Snowcap"]);
    const clara = await createJoinAccounts(app.identity).signIn("clara@example.test", "test");
    const cells = app.workspace.forAccount(clara);
    const browser = "http://127.0.0.1:4175";
    await using connector = await listenCells({ identity: app.identity, cells: signedInCells(app.workspace, () => browser),
      frontend: { index: Buffer.alloc(0), assets: new Map() }, port: 0, clients: [testClient] });
    await using clients = new AsyncDisposableStack();
    async function connect(person: { did: string; email: string } | { did: string; handle: string }) {
      const client = assistant(connector.origin);
      clients.defer(client.close);
      const challenge = (await client.handoff()).hash.slice(1);
      const { id } = await app.identity.signIn(person.did);
      await client.finish(connector.access.finish(challenge, { ...person, id }));
      return client;
    }
    const owner = await connect(clara);
    const bryan = await connect(await verifyLocalCredentials("bryan.test", "test"));
    const admin = await connect(await verifyLocalCredentials("admin.test", "test"));
    const orgs = await cells.query({ type: "ListOrganizations" });
    assert.equal(orgs.type, "ListOrganizations");
    const organizationId = orgs.organizations[0]!.id;
    const dbs = await cells.query({ type: "ListDatabases", organizationId });
    assert.equal(dbs.type, "ListDatabases");
    const databaseId = dbs.databases[0]!.id;
    const tables = await cells.query({ type: "ListTables", organizationId, databaseId });
    assert.equal(tables.type, "ListTables");
    assert.equal(tables.tables.length, 3);
    for (const { id: tableId, name } of tables.tables) {
      const scope = { organizationId, databaseId, tableId };
      const table = await cells.query({ type: "OpenTable", ...scope });
      assert.equal(table.type, "OpenTable");
      assert.equal(table.records.length, name === "Kids" ? 5 : name === "Bus stops" ? 4 : 3);
      if (name === "Kids") {
        for (const client of [bryan, admin]) {
          assert.ok((await client.tool("open_table", scope)).isError);
        }
      }
      if (name !== "Hills") {
        const status = await cells.query({ type: "GetPublicationStatus", ...scope });
        assert.equal(status.type === "GetPublicationStatus" && status.phase, "Private");
        continue;
      }
      const fieldId = table.fields[0]!.id;
      const recordId = table.records.find(r => r.values[fieldId] === "Pine Ridge")!.id;
      const target = { ...scope, recordId, fieldId };
      assert.ok(!(await owner.tool("edit_cell", { ...target, id: randomUUID(), value: "Pine Hill" })).isError);
      assert.ok((await bryan.tool("edit_cell", { ...target, id: randomUUID(), value: "Denied" })).isError);
      const deadline = Date.now() + 15000;
      for (;;) {
        const { structuredContent } = await bryan.tool("read_public_view", { path });
        const view = structuredContent as { rows: { name: string }[] };
        if (view.rows.some(row => row.name === "Pine Hill")) break;
        assert.ok(Date.now() < deadline, "Missing public correction");
        await new Promise(resolve => setTimeout(resolve, 200));
      }
      await cells.execute({ type: "AddRecord", ...scope, id: randomUUID(), name: "Birch Hill" });
    }
  }
  await seed();
  await using reopened = await installation();
  const invitations = await reopened.identity.forPrincipal({ did: reopened.operatorDid }).listSystemInvitations();
  assert.equal(invitations.length, 3);
  assert.equal(invitations.find(i => i.email === "nina-invite@example.test")?.status, "Pending");
  const view = await reopened.workspace.readPublic(path);
  assert.equal(view.uri, uri);
  assert.deepEqual(view.rows.map(r => r.name).sort(), ["Birch Hill", "Cedar Peak", "Pine Hill", "Snowcap"]);
});
