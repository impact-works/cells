import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { approval } from "@cells/application/review";
import { organizations } from "../host/src/organizations.js";
import { verifyLocalCredentials } from "../host/src/identity.js";
import { proofOf } from "../host/src/personal-proof.js";

test("two approvals grant independent Collections and the first still receives edits", async t => {
  const root = await mkdtemp(tmpdir() + "/cells-publishing-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const person = await verifyLocalCredentials("bryan.test", "cells-local-bryan");
  await using installation = await organizations(root);
  const app = installation.forAccount({ did: person.did, id: randomUUID() }, proofOf(person));
  const organizationId = randomUUID();
  const databaseId = randomUUID();
  await app.execute({ type: "CreateOrganization", id: organizationId, name: "Wildflower" });
  await app.execute({ type: "CreateDatabase", organizationId, id: databaseId, name: "Private database" });
  async function publish(name: string, row?: string) {
    const tableId = randomUUID();
    const path = { organizationId, databaseId, tableId };
    await app.execute({ type: "CreateTable", organizationId, databaseId, id: tableId, name });
    const recordId = randomUUID();
    if (row) await app.execute({ type: "AddRecord", ...path, id: recordId, name: row });
    const preview = await app.query({ type: "PreviewPublication", ...path });
    assert.equal(preview.type, "PreviewPublication");
    assert.equal((await app.publishView(approval(preview))).type, "ViewMadePublic");
    async function read() {
      for (let i = 0; i < 50; i++) {
        const status = await app.query({ type: "GetPublicationStatus", ...path });
        assert.equal(status.type, "GetPublicationStatus");
        assert.ok(!status.blocked);
        if (status.phase === "Published" && status.url) return installation.readPublic(new URL(status.url).pathname);
        await delay(200);
      }
      assert.fail("Public View did not become readable");
    }
    return { path, recordId, fieldId: preview.field.id, read, initial: await read() };
  }
  const hills = await publish("Hills", "Pine Ridge");
  const stops = await publish("Bus stops", "Library");
  assert.equal(hills.initial.collection, "social.cells.wildflower.views.hills");
  assert.equal(stops.initial.collection, "social.cells.wildflower.views.busStops");
  assert.equal(stops.initial.rows[0]?.name, "Library");
  const { path, recordId, fieldId } = hills;
  await app.execute({ type: "EditCell", ...path, id: randomUUID(), fieldId, recordId, value: "Pine Summit" });
  assert.deepEqual((await hills.read()).rows, [{ id: hills.initial.rows[0]!.id, name: "Pine Summit" }]);
  assert.deepEqual(await stops.read(), stops.initial);
  const other = await publish("Hills");
  assert.equal(other.initial.collection, "social.cells.wildflower.views.hills2");
  assert.deepEqual(other.initial.rows, []);
});
