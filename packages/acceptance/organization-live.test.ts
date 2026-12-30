import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { openAtprotoStreamStore } from "@cells/storage/atproto";
import { openGroupHost } from "@cells/host";
import { provision, localProof } from "../host/src/provision.js";

test("a founder can create and read private history on the local Group Host", async t => {
  const directory = await mkdtemp(tmpdir() + "/cells-founder-");
  t.after(() => rm(directory, { recursive: true, force: true }));
  const response = await fetch("http://127.0.0.1:2583/xrpc/com.atproto.server.createSession", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: "bryan.test", password: "cells-demo-bryan" }),
  });
  assert.equal(response.status, 200);
  const { did, accessJwt } = await response.json();
  const connection = await provision("Wildflower", did, localProof(accessJwt));
  assert.equal(connection.member, did);
  assert.equal(connection.scope.includes("repo:"), false);
  const file = directory + "/grant";
  await writeFile(file, JSON.stringify(connection), { mode: 0o600 });
  const { atproto } = await openGroupHost(file);
  const store = openAtprotoStreamStore(atproto);
  const id = randomUUID();
  const event = { type: "OrganizationCreated" as const, data: { id, name: "Wildflower", accountId: randomUUID() } };
  await store.append("Organization-" + id, 0n, event);
  assert.deepEqual((await store.read("Organization-" + id)).events, [event]);
  const { repo, collection, space, origin } = connection;
  const result = await fetch(origin + "/xrpc/com.atproto.space.listRecords?" + new URLSearchParams({ space, repo, collection }));
  assert.equal(result.status, 401);
  assert.doesNotMatch(await result.text(), /Wildflower/);
});
