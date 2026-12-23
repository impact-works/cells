import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { ExpectedVersionConflictError } from "@event-driven-io/emmett";
import { Unavailable } from "@cells/application";
import { openCells } from "@cells/local";
import { openAtprotoEventStore } from "emmett-atproto";
import { atprotoTestConfig } from "./support/atproto.js";
import { observeWildflower } from "./support/atproto-demo.js";

test("real Space XRPC commits a batch atomically and keeps records out of anonymous, unrelated and public reads", async () => {
  const { pds, repo, space, collection, authenticatedFetch } = atprotoTestConfig();
  const unrelated = process.env.CELLS_ATPROTO_UNRELATED_TOKEN;
  assert.ok(unrelated, "Expected a separate local PDS Account token");
  const target = { space, repo, collection };
  const marker = "fictional-private-marker";
  const url = (method: string, params: Record<string, string>) =>
    new URL(`/xrpc/${method}?${new URLSearchParams(params)}`, pds);
  const create = (rkey: string, text: string) => ({
    $type: "com.atproto.space.applyWrites#create", collection, rkey, value: { $type: collection, text },
  });
  const write = (writes: ReturnType<typeof create>[]) => authenticatedFetch(new URL("/xrpc/com.atproto.space.applyWrites", pds), {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ space, repo, validate: false, writes }),
  });
  const first = await write([create("occupied", marker)]);
  assert.equal(first.status, 200);
  await first.json();
  const duplicate = await write([create("must-roll-back", "fictional"), create("occupied", "must-not-overwrite")]);
  assert.equal(duplicate.status, 400);
  assert.equal((await duplicate.json()).error, "RecordAlreadyExists");

  const listing = url("com.atproto.space.listRecords", target);
  const exact = url("com.atproto.space.getRecord", { ...target, rkey: "occupied" });
  const owner = await authenticatedFetch(listing);
  assert.equal(owner.status, 200);
  const { records } = await owner.json();
  assert.deepEqual(records.map(({ rkey, value }: { rkey: string; value: { text: string } }) => [rkey, value.text]),
    [["occupied", marker]]);
  const ownerExact = await authenticatedFetch(exact);
  assert.equal(ownerExact.status, 200);
  assert.equal((await ownerExact.json()).value.text, marker);

  for (const endpoint of [listing, exact]) {
    for (const headers of [{}, { Authorization: `Bearer ${unrelated}` }] as HeadersInit[]) {
      const refused = await fetch(endpoint, { headers, redirect: "error" });
      assert.ok([400, 401, 403, 404].includes(refused.status));
      assert.ok(!(await refused.text()).includes(marker));
    }
  }

  const publicList = await fetch(url("com.atproto.repo.listRecords", { repo, collection }), { redirect: "error" });
  assert.equal(publicList.status, 200);
  assert.deepEqual((await publicList.json()).records, []);
  const publicExact = await fetch(url("com.atproto.repo.getRecord", { repo, collection, rkey: "occupied" }), { redirect: "error" });
  assert.ok([400, 404].includes(publicExact.status));
  assert.ok(!(await publicExact.text()).includes(marker));
  const publicRepo = await fetch(url("com.atproto.sync.getRepo", { did: repo }), { redirect: "error" });
  assert.equal(publicRepo.status, 200);
  assert.ok(!Buffer.from(await publicRepo.arrayBuffer()).includes(marker));
});

test("real adapter rejects holes, arbitrates concurrent batches and reads multiple pages in numeric order", async () => {
  const config = atprotoTestConfig();
  const store = openAtprotoEventStore(config);
  const stream = "fictional-feed";
  const event = (number: number) => ({ type: "EntryAdded", data: { number } });
  const append = (expectedStreamVersion: bigint, numbers: number[]) =>
    store.appendToStream(stream, numbers.map(event), { expectedStreamVersion });
  const conflict = (current: bigint, expected: bigint) => (error: unknown) =>
    error instanceof ExpectedVersionConflictError && error.current === current && error.expected === expected;

  assert.equal((await store.readStream(stream)).streamExists, false);
  await assert.rejects(append(2n, [9]), conflict(0n, 2n));

  async function race(version: bigint) {
    // Release both clients only after each one has read the same head.
    const ready = Promise.withResolvers<void>();
    let writes = 0;
    const timeout = setTimeout(() => ready.reject(new Error("Both Space writers did not reach applyWrites")), 10_000);
    const writer = () => openAtprotoEventStore({
      ...config,
      async authenticatedFetch(input, init) {
        if (new URL(String(input)).pathname.endsWith(".applyWrites")) {
          if (++writes === 2) ready.resolve();
          await ready.promise;
        }
        return config.authenticatedFetch(input, init);
      },
    });
    try {
      const submissions = [[1, 2], [3, 4]];
      const results = await Promise.allSettled(submissions.map((batch) =>
        writer().appendToStream(stream, batch.map(event), { expectedStreamVersion: version })));
      assert.equal(writes, 2);
      assert.equal(results.filter(({ status }) => status === "fulfilled").length, 1);
      const loser = results.find((result) => result.status === "rejected");
      assert.ok(loser && conflict(version + 2n, version)(loser.reason));
      const winner = results.findIndex(({ status }) => status === "fulfilled");
      const success = results[winner];
      assert.deepEqual(success, { status: "fulfilled", value: {
        createdNewStream: version === 0n, nextExpectedStreamVersion: version + 2n,
      } });
      return submissions[winner]!;
    } finally {
      clearTimeout(timeout);
    }
  }

  const first = await race(0n);
  const next = await race(2n);
  await assert.rejects(append(3n, [9]), conflict(4n, 3n));
  await assert.rejects(append(5n, [9]), conflict(4n, 5n));
  const more = Array.from({ length: 49 }, (_, i) => i + 5);
  await append(4n, more);
  const { currentStreamVersion, events } = await store.readStream(stream);
  assert.equal(currentStreamVersion, 53n);
  assert.deepEqual(events.map(({ metadata }) => metadata.streamPosition), events.map((_, i) => BigInt(i + 1)));
  assert.deepEqual(events.map(({ data }) => data.number), [...first, ...next, ...more]);
  assert.deepEqual((await store.listStreams()).map(({ name }) => name), [stream]);
});

test("Colleen recovers a lost reply and a clean process rediscovers all Wildflower IDs and rows", async (t) => {
  const config = atprotoTestConfig();
  const folder = await mkdtemp(join(tmpdir(), "cells-pds-reader-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  let discardNextReply = false;
  let lost = 0;
  const cells = await openCells({
    accountId: "colleen",
    atproto: {
      ...config,
      async authenticatedFetch(input, init) {
        const result = await config.authenticatedFetch(input, init);
        if (discardNextReply && new URL(String(input)).pathname.endsWith(".applyWrites")) {
          discardNextReply = false;
          assert.equal(result.status, 200);
          await result.arrayBuffer();
          lost++;
          throw new Error("Committed reply deliberately discarded");
        }
        return result;
      },
    },
  });
  const [organizationId, databaseId, tableId] = Array.from({ length: 3 }, () => randomUUID()) as [string, string, string];
  const names = ["Sam", "Jo", "Alex"];
  const rowIds = names.map(() => randomUUID());
  let written: Awaited<ReturnType<typeof observeWildflower>>;
  try {
    await cells.execute({ type: "CreateOrganization", id: organizationId, name: "Wildflower" });
    await cells.execute({ type: "CreateDatabase", id: databaseId, organizationId, name: "Wildflower Ski Days" });
    await cells.execute({ type: "CreateTable", id: tableId, organizationId, databaseId, name: "Kids" });
    for (const [i, name] of names.entries()) {
      const command = { type: "AddRecord", id: rowIds[i]!, organizationId, databaseId, tableId, name } as const;
      if (i === 0) discardNextReply = true;
      assert.deepEqual(await cells.execute(command), { id: command.id });
      if (i === 0) assert.deepEqual(await cells.execute(command), { id: command.id });
    }
    assert.equal(lost, 1);
    written = await observeWildflower(cells, config);
  } finally {
    await cells.close();
  }
  const { stdout } = await promisify(execFile)(process.execPath, [
    "--import", import.meta.resolve("tsx"),
    fileURLToPath(new URL("./support/atproto-demo.ts", import.meta.url)), "--read",
  ], {
    cwd: folder,
    env: {
      CELLS_ATPROTO_PDS: config.pds,
      CELLS_ATPROTO_REPO: config.repo,
      CELLS_ATPROTO_SPACE: config.space,
      CELLS_ATPROTO_COLLECTION: config.collection,
      CELLS_ATPROTO_ACCESS_TOKEN: process.env.CELLS_ATPROTO_ACCESS_TOKEN,
    },
    timeout: 30_000,
  });
  assert.deepEqual(await readdir(folder), []);
  assert.deepEqual(JSON.parse(stdout), written);
  assert.equal(written.organization?.id, organizationId);
  assert.equal(written.database?.id, databaseId);
  assert.equal(written.roster.table.id, tableId);
  assert.deepEqual(written.organizationHistory, { version: "1", events: [{
    version: "1", type: "OrganizationCreated", data: { id: organizationId, name: "Wildflower", accountId: "colleen" },
  }] });
  assert.equal(written.databaseHistory.version, "5");
  assert.deepEqual(written.databaseHistory.events.map(({ version, type, data }) => [version, type, data.accountId]), [
    ["1", "DatabaseCreated", "colleen"], ["2", "TableCreated", "colleen"],
    ["3", "RecordAdded", "colleen"], ["4", "RecordAdded", "colleen"], ["5", "RecordAdded", "colleen"],
  ]);
  assert.deepEqual(written.roster.records.map(({ id }) => id), rowIds);
  const [field] = written.roster.fields;
  assert.ok(field && field.id === (written.databaseHistory.events[1]?.data.primaryField as { id: string }).id);
  assert.deepEqual(written.roster.records.map(({ values }) => values[field.id]), names);
  const matt = await openCells({ atproto: config, accountId: "matt" });
  try {
    const open = { type: "OpenTable", organizationId, databaseId, tableId } as const;
    const denied = await matt.query(open).catch((error: unknown) => error);
    const missing = await matt.query({ ...open, organizationId: randomUUID() }).catch((error: unknown) => error);
    assert.ok(denied instanceof Unavailable && missing instanceof Unavailable);
    assert.equal(denied.message, missing.message);
    await assert.rejects(matt.execute({
      type: "AddRecord", organizationId, databaseId, tableId, id: rowIds[0]!, name: names[0]!,
    }), Unavailable);
  } finally {
    await matt.close();
  }
  t.diagnostic("Reopened the original IDs and six events across private Organization and Database streams. Denied and missing reads agreed.");
});
