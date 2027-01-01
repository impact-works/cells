import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { installation } from "../host/src/installation.js";
import { createJoinAccounts } from "@cells/host";
import { verifyLocalCredentials } from "../host/src/identity.js";

test("each seeded local PDS identity signs in with the shared test password", async () => {
  for (const handle of ["matt.test", "bryan.test", "nina.test"]) {
    const person = await verifyLocalCredentials(handle, "test");
    assert.equal(person.handle, handle);
  }
});

test("seed again after a correction and addition preserves both and the original link", async t => {
  const root = await mkdtemp(tmpdir() + "/cells-seed-");
  t.after(() => rm(root, { recursive: true, force: true }));
  process.env.CELLS_DATA_DIR = root;
  const seed = () => promisify(execFile)(process.execPath, ["--import", "tsx", "scripts/seed.ts"]);
  {
    await using empty = await installation();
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
      if (name !== "Hills") {
        const status = await cells.query({ type: "GetPublicationStatus", ...scope });
        assert.equal(status.type === "GetPublicationStatus" && status.phase, "Private");
        continue;
      }
      const fieldId = table.fields[0]!.id;
      const recordId = table.records.find(r => r.values[fieldId] === "Pine Ridge")!.id;
      await cells.execute({ type: "EditCell", ...scope, id: randomUUID(), recordId, fieldId, value: "Pine Summit" });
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
  assert.deepEqual(view.rows.map(r => r.name).sort(), ["Birch Hill", "Cedar Peak", "Pine Summit", "Snowcap"]);
});
