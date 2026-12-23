import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { test } from "node:test";
import { ExpectedVersionConflictError } from "@event-driven-io/emmett";
import { openAtprotoEventStore } from "emmett-atproto";
import { groupHostFixture } from "./support/group-host-fixture.js";
import { openGroupHost } from "../packages/local/src/group-host.js";

const schemaCollection = "com.atproto.lexicon.schema";
const roomCollection = "test.nclt.room";
const privateMarker = "fictional-private-tenant";
const schema = {
  $type: schemaCollection,
  lexicon: 1,
  id: roomCollection,
  defs: { main: { type: "record", key: "any", record: {
    type: "object", required: ["name"], properties: { name: { type: "string" } },
  } } },
};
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
  assert.equal((await publicWrite(schemaCollection, roomCollection, schema)).status, 200);
  assert.equal((await publicWrite(roomCollection, "fixture-room", room)).status, 200);
  const outsideScope = await publicWrite("test.nclt.tenant", "fixture-tenant", { $type: "test.nclt.tenant", privateMarker });
  assert.equal(outsideScope.status, 403);
  assert.equal((await outsideScope.json()).error, "ScopeMissing");

  assert.equal((await stat(configPath)).mode & 0o777, 0o600);
  const before = await readFile(configPath);
  const child = await promisify(execFile)(process.execPath, ["--import", import.meta.resolve("tsx"),
    fileURLToPath(new URL("./support/group-host-reopen.ts", import.meta.url)), configPath, stream,
  ], { timeout: 20_000 });
  assert.deepEqual(JSON.parse(child.stdout), [winner, {
    type: "RecordAdded", data: { privateMarker, attempt: "after restart" },
  }]);
  assert.ok(!before.equals(await readFile(configPath)), "The persisted session must rotate across processes");
  assert.equal((await stat(configPath)).mode & 0o777, 0o600);

  const schemaRead = await readPublic("getRecord", { collection: schemaCollection, rkey: roomCollection });
  assert.equal(schemaRead.status, 200);
  assert.deepEqual((await schemaRead.json()).value, schema);
  const rooms = await readPublic("listRecords", { collection: roomCollection });
  assert.equal(rooms.status, 200);
  assert.deepEqual((await rooms.json()).records.map(({ uri, value }: { uri: string; value: object }) => ({ uri, value })), [
    { uri: `at://${repo}/${roomCollection}/fixture-room`, value: room },
    { uri: `at://${repo}/${roomCollection}/after-restart`, value: { $type: roomCollection, name: "Wood studio" } },
  ]);
  const publicRepo = await readPublic("describeRepo", {});
  assert.equal(publicRepo.status, 200);
  assert.deepEqual((await publicRepo.json()).collections.sort(), [schemaCollection, roomCollection]);
  const car = await fetch(endpoint("com.atproto.sync.getRepo", { did: repo }));
  assert.equal(car.status, 200);
  assert.ok(!Buffer.from(await car.arrayBuffer()).includes(privateMarker));
});
