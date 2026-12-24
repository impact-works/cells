import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { test } from "node:test";
import { ExpectedVersionConflictError } from "@event-driven-io/emmett";
import { openAtprotoEventStore } from "emmett-atproto";
import { groupHostFixture } from "./support/group-host-fixture.js";
import { openGroupHost } from "../packages/local/src/group-host.js";

import { openMcpClient } from "./support/mcp.js";
import { roomCollection, roomSchema as schema, roomsPath, schemaCollection } from "./support/public-repo.js";
const privateMarker = "fictional-private-tenant";
const room = { $type: roomCollection, name: "Metal studio" };

test("a member-approved Group Host session keeps create-only history private and publishes Rooms across a process restart", async (t) => {
  const configPath = await groupHostFixture(t);
  const { atproto, publicFetch } = await openGroupHost(configPath);
  const { pds, repo, space, collection } = atproto;
  const endpoint = (nsid: string, params: Record<string, string>) =>
    new URL(`/xrpc/${nsid}?${new URLSearchParams(params)}`, pds);
  const readPrivate = () => fetch(endpoint("com.atproto.space.listRecords", { space, repo, collection }));
  const readPublic = (nsid: string, params: Record<string, string>) =>
    fetch(endpoint(`com.atproto.repo.${nsid}`, { repo, ...params }));
  const publicWrite = (target: string, rkey: string, record: object) =>
    publicFetch(new URL("/xrpc/com.atproto.repo.createRecord", pds), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repo, collection: target, rkey, record, validate: false }),
    });
  const publicUpdate = (target: string, rkey: string, record: object, swapRecord: string) =>
    publicFetch(new URL("/xrpc/com.atproto.repo.putRecord", pds), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repo, collection: target, rkey, record, validate: false, swapRecord }),
    });

  const ready = Promise.withResolvers<void>();
  let arrived = 0;
  const timer = setTimeout(() => ready.reject(new Error("Both appends must reach the host")), 5_000);
  const store = openAtprotoEventStore({ ...atproto, async authenticatedFetch(input, init) {
    if (new URL(String(input)).pathname.endsWith(".applyWrites")) {
      if (++arrived === 2) ready.resolve();
      await ready.promise;
    }
    return atproto.authenticatedFetch(input, init);
  } });
  const events = ["first", "second"].map((attempt) => ({ type: "RecordAdded", data: { privateMarker, attempt } }));
  const stream = "fictional-rooms";
  const results = await Promise.allSettled(events.map((event) =>
    store.appendToStream(stream, [event], { expectedStreamVersion: 0n }))).finally(() => clearTimeout(timer));
  const winningIndex = results.findIndex((result) => result.status === "fulfilled");
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1,
    results.map((result) => result.status === "rejected" ? String(result.reason) : "committed").join(", "));
  const conflict = results[1 - winningIndex];
  assert.ok(conflict?.status === "rejected" && conflict.reason instanceof ExpectedVersionConflictError);
  assert.equal(conflict.reason.current, 1n);
  assert.equal(conflict.reason.expected, 0n);
  const winner = events[winningIndex]!;
  assert.deepEqual((await store.readStream(stream)).events.map(({ type, data }) => ({ type, data })), [winner]);

  const anonymous = await readPrivate();
  assert.equal(anonymous.status, 401);
  assert.ok(!(await anonymous.text()).includes(privateMarker));
  const publishedSchema = await publicWrite(schemaCollection, roomCollection, schema);
  assert.equal(publishedSchema.status, 200);
  const createdRoom = await publicWrite(roomCollection, "fixture-room", room);
  assert.equal(createdRoom.status, 200);
  const { uri, cid } = await createdRoom.json();
  const correctedRoom = { ...room, name: "Metal workshop" };
  const update = await publicUpdate(roomCollection, "fixture-room", correctedRoom, cid);
  assert.equal(update.status, 200);
  assert.equal((await update.json()).uri, uri);
  const stale = await publicUpdate(roomCollection, "fixture-room", room, cid);
  assert.equal(stale.status, 400);
  assert.equal((await stale.json()).error, "InvalidSwap");
  const schemaUpdate = await publicUpdate(schemaCollection, roomCollection, { ...schema, lexicon: 2 }, (await publishedSchema.json()).cid);
  assert.equal(schemaUpdate.status, 403);
  assert.equal((await schemaUpdate.json()).error, "ScopeMissing");
  const outsideScope = await publicWrite("test.nclt.tenant", "fixture-tenant", { $type: "test.nclt.tenant", privateMarker });
  assert.equal(outsideScope.status, 403);
  assert.equal((await outsideScope.json()).error, "ScopeMissing");

  assert.equal((await stat(configPath)).mode & 0o777, 0o600);
  const { refreshToken } = JSON.parse(await readFile(configPath, "utf8"));
  const child = await promisify(execFile)(process.execPath, ["--import", import.meta.resolve("tsx"),
    fileURLToPath(new URL("./support/group-host-reopen.ts", import.meta.url)), configPath, stream,
  ], { timeout: 20_000 });
  assert.deepEqual(JSON.parse(child.stdout), [winner, {
    type: "RecordAdded", data: { privateMarker, attempt: "after restart" },
  }]);
  assert.ok(await refreshTokenChanged(configPath, refreshToken), "The persisted refresh token must rotate across processes");
  assert.equal((await stat(configPath)).mode & 0o777, 0o600);

  const schemaRead = await readPublic("getRecord", { collection: schemaCollection, rkey: roomCollection });
  assert.equal(schemaRead.status, 200);
  assert.deepEqual((await schemaRead.json()).value, schema);
  const rooms = await readPublic("listRecords", { collection: roomCollection });
  assert.equal(rooms.status, 200);
  assert.deepEqual((await rooms.json()).records.map(({ uri, value }: { uri: string; value: object }) => ({ uri, value })), [
    { uri: `at://${repo}/${roomCollection}/fixture-room`, value: correctedRoom },
    { uri: `at://${repo}/${roomCollection}/after-restart`, value: { $type: roomCollection, name: "Wood studio" } },
  ]);
  const publicRepo = await readPublic("describeRepo", {});
  assert.equal(publicRepo.status, 200);
  assert.deepEqual((await publicRepo.json()).collections.sort(), [schemaCollection, roomCollection]);
  const car = await fetch(endpoint("com.atproto.sync.getRepo", { did: repo }));
  assert.equal(car.status, 200);
  assert.ok(!Buffer.from(await car.arrayBuffer()).includes(privateMarker));
});


async function refreshTokenChanged(config: string, previous: string): Promise<boolean> {
  const { refreshToken } = JSON.parse(await readFile(config, "utf8"));
  return typeof refreshToken === "string" && refreshToken.length > 0 && refreshToken !== previous;
}

test("the NCLT Rooms Default View supplies independent YAML with Cells stopped and catches up after a fresh process", async (t) => {
  const config = await groupHostFixture(t);
  const { origin, repo, space, collection } = JSON.parse(await readFile(config, "utf8"));
  const exec = promisify(execFile);
  const reader = fileURLToPath(new URL("../scripts/rooms-yaml.mjs", import.meta.url));
  const yaml = async () => (await exec(process.execPath, [reader, origin, repo, roomCollection], { timeout: 10_000 })).stdout;
  async function anonymous(nsid: string, args: Record<string, string>) {
    return fetch(new URL(`/xrpc/${nsid}?${new URLSearchParams(args)}`, origin), { signal: AbortSignal.timeout(5_000) });
  }
  async function publicSnapshot() {
    const response = await anonymous("com.atproto.sync.getLatestCommit", { did: repo });
    assert.equal(response.status, 200);
    return response.json();
  }

  let mcp: Awaited<ReturnType<typeof openMcpClient>> | undefined;
  t.after(() => mcp?.close());
  let prompts = 0;
  const start = (as: "matt" | "colleen") => openMcpClient(config, as, {
    env: { CELLS_STORAGE: "group-host" },
    async elicit(params) {
      assert.equal(params.mode, "form");
      assert.equal(params.message, [
        "Publish the Rooms Default View?",
        "NCLT · 606 Arts Space",
        "Anyone will be able to read and copy the Name of all 3 Rooms, including the Names of Rooms you add later. Blank Names and future edits will also be public. Others can keep copies.",
      ].join("\n\n"));
      prompts++;
      return { action: "accept", content: { publish: true } };
    },
  });
  async function call(name: string, args: Record<string, string> = roomsPath) {
    assert.ok(mcp);
    const result = await mcp.callTool({ name, arguments: args });
    assert.equal(result.isError, undefined, name);
    assert.ok(result.structuredContent);
    return result.structuredContent as Record<string, unknown>;
  }
  async function waitPublished() {
    for (let attempt = 0; attempt < 100; attempt++) {
      const status = await call("get_publication_status");
      if (status.phase === "Published") return status;
      await delay(70);
    }
    assert.fail("Rooms did not reach Published");
  }
  function entries(output: string, names: string[]) {
    const matches = [...output.matchAll(/^- id: (".*")\n {2}name: (".*")\n/gm)];
    assert.equal(matches.map(([entry]) => entry).join(""), output);
    const namesToIds = Object.fromEntries(matches.map(([, id, name]) => [JSON.parse(name!), JSON.parse(id!)]));
    assert.deepEqual(Object.keys(namesToIds).sort(), [...names].sort());
    assert.equal(matches.length, names.length);
    assert.equal(new Set(Object.values(namesToIds)).size, names.length);
    return namesToIds;
  }

  mcp = await start("matt");
  const { organizationId, databaseId, tableId } = roomsPath;
  assert.deepEqual(await call("create_database", { organizationId, id: databaseId, name: "606 Arts Space" }), { id: databaseId });
  assert.deepEqual(await call("create_table", { organizationId, databaseId, id: tableId, name: "Rooms" }), { id: tableId });
  const originalNames = ["Metal studio", "Wood studio", "Gallery"];
  const metalId = randomUUID();
  for (const name of originalNames) {
    await call("add_record", { ...roomsPath, id: name === "Metal studio" ? metalId : randomUUID(), name });
  }

  const unpublished = await anonymous("com.atproto.repo.listRecords", { repo, collection: roomCollection });
  assert.equal(unpublished.status, 200);
  assert.deepEqual((await unpublished.json()).records, []);
  assert.equal((await call("get_publication_status")).phase, "Private");
  assert.deepEqual(await call("publish_view"), { type: "ViewMadePublic" });
  assert.equal(prompts, 1);
  const initial = await waitPublished();
  await mcp.close();
  mcp = undefined;
  const firstYaml = await yaml();
  const first = entries(firstYaml, originalNames);
  assert.equal(await yaml(), firstYaml);

  const completed = await publicSnapshot();
  const { refreshToken } = JSON.parse(await readFile(config, "utf8"));
  mcp = await start("matt");
  assert.deepEqual(await call("get_publication_status"), initial);
  assert.ok(await refreshTokenChanged(config, refreshToken), "The fresh Cells process must rotate its refresh token");
  assert.deepEqual(await publicSnapshot(), completed);

  const table = await call("open_table");
  const [nameField] = table.fields as { id: string }[];
  assert.ok(nameField);
  await call("edit_cell", { ...roomsPath, id: randomUUID(), recordId: metalId, fieldId: nameField.id, value: "Metal workshop" });
  const corrected = await waitPublished();
  assert.notEqual(corrected.completedRevision, initial.completedRevision);
  const correctedNames = ["Metal workshop", "Wood studio", "Gallery"];
  const { "Metal studio": metalPublicId, ...neighbours } = first;
  const correctedEntries = entries(await yaml(), correctedNames);
  assert.deepEqual(correctedEntries, { ...neighbours, "Metal workshop": metalPublicId });

  await call("add_record", { ...roomsPath, id: randomUUID(), name: "Pottery studio" });
  const updated = await waitPublished();
  assert.notEqual(updated.completedRevision, corrected.completedRevision);
  assert.equal(updated.initialRevision, initial.initialRevision);
  const four = await yaml();
  const { "Pottery studio": fourth, ...previous } = entries(four, [...correctedNames, "Pottery studio"]);
  assert.ok(fourth);
  assert.deepEqual(previous, correctedEntries);
  const updatedCommit = await publicSnapshot();
  const tenantsId = randomUUID();
  await call("create_table", { organizationId, databaseId, id: tenantsId, name: "Tenants" });
  await call("add_record", { ...roomsPath, tableId: tenantsId, id: randomUUID(), name: "Example Arts Society" });
  assert.deepEqual(await call("get_publication_status"), updated);
  assert.equal(prompts, 1);
  await mcp.close();

  mcp = await start("colleen");
  for (const name of ["open_table", "preview_publication", "publish_view", "get_publication_status"]) {
    const denied = await mcp.callTool({ name, arguments: roomsPath });
    assert.deepEqual(denied, { isError: true, content: [{ type: "text", text: "Unavailable" }] });
  }
  await mcp.close();
  mcp = undefined;

  assert.equal(await yaml(), four);
  assert.deepEqual(await publicSnapshot(), updatedCommit);
  const description = await anonymous("com.atproto.repo.describeRepo", { repo });
  assert.equal(description.status, 200);
  assert.deepEqual((await description.json()).collections.sort(), [schemaCollection, roomCollection]);
  const privateHistory = await anonymous("com.atproto.space.listRecords", { space, repo, collection });
  assert.equal(privateHistory.status, 401);
  const car = await anonymous("com.atproto.sync.getRepo", { did: repo });
  assert.equal(car.status, 200);
  const bytes = Buffer.from(await car.arrayBuffer());
  for (const privateText of ["Example Arts Society", "606 Arts Space", "Tenants", "ViewMadePublic", "PublicationCompleted",
    "RecordAdded", "CellEdited", organizationId, databaseId, tableId, metalId]) {
    assert.ok(!bytes.includes(privateText), "Public CAR exposed private data");
  }
});
