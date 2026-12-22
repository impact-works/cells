import assert from "node:assert/strict";
import { test } from "node:test";
import { ExpectedVersionConflictError, type Event } from "@event-driven-io/emmett";
import { openAtprotoEventStore } from "emmett-atproto";

const pds = "http://127.0.0.1:2583";
const repo = "did:plc:owner";
const space = "at://did:plc:owner/space/com.example.private/demo";
const collection = "com.example.event";
const stream = "example/one";

type Example = Event<"Recorded", { number: number }, { source: string; timestamp: Date }, 2>;
const timestamp = new Date("2026-12-22T12:00:00Z");
const event = (number: number): Example => ({
  type: "Recorded", data: { number }, metadata: { source: "example", timestamp }, schemaVersion: 2,
});

function fixture() {
  const records = new Map<string, unknown>();
  const calls: string[] = [];
  let listFailure: Response | undefined;
  let dropReply = false;
  const authenticatedFetch: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.origin, pds);
    assert.equal(init?.redirect, "error");
    calls.push(url.pathname);
    switch (url.pathname) {
      case "/xrpc/com.atproto.space.listRecords": {
        if (listFailure) return listFailure;
        assert.deepEqual(Object.fromEntries([...url.searchParams].filter(([key]) => key !== "cursor")), {
          space, repo, collection, limit: "50",
        });
        const matches = [...records.entries()].reverse();
        const offset = Number(url.searchParams.get("cursor") ?? 0);
        return Response.json({
          records: matches.slice(offset, offset + 2).map(([rkey, value]) => ({ collection, rkey, cid: "fixture", value })),
          cursor: offset + 2 < matches.length ? String(offset + 2) : undefined,
        });
      }
      case "/xrpc/com.atproto.space.applyWrites": {
        assert.equal(init?.method, "POST");
        const body = JSON.parse(String(init.body));
        assert.equal(body.space, space);
        assert.equal(body.repo, repo);
        const writes = new Map<string, unknown>();
        for (const write of body.writes) {
          assert.equal(write.$type, "com.atproto.space.applyWrites#create");
          assert.equal(write.collection, collection);
          if (records.has(write.rkey) || writes.has(write.rkey)) {
            return Response.json({ error: "RecordAlreadyExists" }, { status: 400 });
          }
          writes.set(write.rkey, write.value);
        }
        for (const [key, value] of writes) records.set(key, value);
        if (dropReply) throw new Error("response lost");
        return Response.json({});
      }
      default:
        throw new Error("Unexpected XRPC method");
    }
  };
  return {
    store: openAtprotoEventStore({ pds, repo, space, collection, authenticatedFetch }),
    records, calls,
    failReads(response: Response) { listFailure = response; },
    dropReply() { dropReply = true; },
  };
}

function conflict(current: bigint, expected: bigint) {
  return (error: unknown) => error instanceof ExpectedVersionConflictError
    && error.current === current && error.expected === expected;
}

test("reads the missing stream and replays multi-page events and metadata by bigint position", async () => {
  const { store, records } = fixture();
  assert.deepEqual(await store.readStream(stream), { currentStreamVersion: 0n, streamExists: false, events: [] });
  const batch = Array.from({ length: 12 }, (_, i) => event(i));
  assert.deepEqual(await store.appendToStream(stream, batch, { expectedStreamVersion: 0n }), {
    createdNewStream: true, nextExpectedStreamVersion: 12n,
  });
  await store.appendToStream("other/stream", [event(20)], { expectedStreamVersion: 0n });
  const result = await store.readStream<Example>(stream);
  assert.equal(result.streamExists, true);
  assert.equal(result.currentStreamVersion, 12n);
  assert.deepEqual(result.events.map(({ data }) => data.number), batch.map(({ data }) => data.number));
  for (const [index, recorded] of result.events.entries()) {
    assert.equal(recorded.type, "Recorded");
    assert.equal(recorded.kind, "Event");
    assert.equal(recorded.schemaVersion, 2);
    assert.equal(recorded.metadata.streamName, stream);
    assert.equal(recorded.metadata.streamPosition, BigInt(index + 1));
    assert.equal(recorded.metadata.source, "example");
    assert.deepEqual(recorded.metadata.timestamp, timestamp);
  }
  assert.equal(new Set(result.events.map(({ metadata }) => metadata.messageId)).size, 12);
  assert.equal(records.size, 13);
  assert.deepEqual((await store.listStreams()).map(({ name, firstEvent }) => [name, firstEvent.data.number]), [
    [stream, 0], ["other/stream", 20],
  ]);
});

test("rejects ahead and stale versions and a concurrent loser without assigning another position", async () => {
  const { store, records, calls } = fixture();
  await assert.rejects(store.appendToStream(stream, [event(1)], { expectedStreamVersion: 2n }), conflict(0n, 2n));
  assert.ok(!calls.some((path) => path.endsWith(".applyWrites")));
  const pair = await Promise.allSettled([
    store.appendToStream(stream, [event(1), event(2)], { expectedStreamVersion: 0n }),
    store.appendToStream(stream, [event(3), event(4)], { expectedStreamVersion: 0n }),
  ]);
  assert.equal(pair.filter(({ status }) => status === "fulfilled").length, 1);
  const rejected = pair.find(({ status }) => status === "rejected");
  assert.ok(rejected?.status === "rejected");
  assert.ok(conflict(2n, 0n)(rejected.reason));
  await assert.rejects(store.appendToStream(stream, [event(7)], { expectedStreamVersion: 1n }), conflict(2n, 1n));
  await assert.rejects(store.appendToStream(stream, [event(7)], { expectedStreamVersion: 3n }), conflict(2n, 3n));
  assert.equal(records.size, 2);
});

test("snapshots a mutable batch before reading the head", async () => {
  const { store } = fixture();
  const entry = event(1);
  const batch = [entry];
  const pending = store.appendToStream(stream, batch, { expectedStreamVersion: 0n });
  entry.data.number = 2;
  batch.length = 0;

  const { nextExpectedStreamVersion } = await pending;
  const { events } = await store.readStream<Example>(stream);
  assert.deepEqual({ nextExpectedStreamVersion, values: events.map(({ data }) => data.number) }, {
    nextExpectedStreamVersion: 1n, values: [1],
  });
});

test("surfaces uncertainty and an exact-version retry cannot duplicate a committed append", async () => {
  const { store, dropReply, records } = fixture();
  dropReply();
  await assert.rejects(store.appendToStream(stream, [event(1)], { expectedStreamVersion: 0n }), /response lost/);
  await assert.rejects(store.appendToStream(stream, [event(1)], { expectedStreamVersion: 0n }), conflict(1n, 0n));
  assert.equal(records.size, 1);
});

test("fails closed on missing history, access errors and lossy event payloads", async () => {
  const { store, records, failReads } = fixture();
  await assert.rejects(store.appendToStream(stream, [{ type: "Invalid", data: { value: undefined } }], {
    expectedStreamVersion: 0n,
  }), /JSON/);
  await store.appendToStream(stream, [event(1), event(2)], { expectedStreamVersion: 0n });
  const firstKey = [...records.keys()][0]!;
  records.delete(firstKey);
  await assert.rejects(store.readStream(stream), /Non-contiguous/);
  failReads(Response.json({ error: "RepoNotFound", message: "private detail" }, { status: 400 }));
  await assert.rejects(store.readStream(stream), (error: unknown) =>
    error instanceof Error && error.message.includes("RepoNotFound") && !error.message.includes("private detail"));
});
