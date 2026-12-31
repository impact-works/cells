import { session } from "../../../scripts/test-resources.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createIdentity, databaseStream, databaseStreamPrefix, VersionConflict,
} from "@cells/application";
import { openAtprotoStreamStore } from "../src/atproto.js";
import { openMemoryStore } from "../src/memory.js";
import { openSQLiteJoinStore, openSQLiteStore } from "../src/sqlite.js";
import { atprotoTestConfig, created, database, orgStream, sqliteFile, wildflowerId } from "./testing.js";

const table = {
  type: "TableCreated",
  data: {
    id: "8e45e017-6811-4e93-90c6-29dc44b0424d", databaseId: database.data.id, name: "Kids", accountId: "clara",
    primaryField: { id: "8e45e017-6811-4e93-90c6-29dc44b0424e", name: "Name", type: "Text" },
  },
} as const;

const dbStream = databaseStream({ organizationId: wildflowerId, databaseId: database.data.id });

test("reopens and discovers an Organization and its separate Database in SQLite", async (t) => {
  const file = await sqliteFile(t);
  {
    await using writer = await session(openSQLiteStore(file));
    await writer.append(orgStream, 0n, created);
    await writer.append(dbStream, 0n, database);
  }

  await using reader = await session(openSQLiteStore(file));
  assert.deepEqual(await reader.read(orgStream), { version: 1n, events: [created] });
  assert.deepEqual(await reader.read(dbStream), { version: 1n, events: [database] });
  assert.deepEqual(await reader.listStreams("Organization-"), [orgStream]);
  assert.deepEqual(await reader.listStreams(databaseStreamPrefix(wildflowerId)), [dbStream]);
});

test("Reopening SQLite restores the Account from its accepted System invitation", async (t) => {
  const file = await sqliteFile(t);
  const matt = { did: "did:plc:fictionalmatt" };
  const clara = "did:plc:fictionalclara";
  let link = "";
  const options = {
    operatorDid: matt.did, origin: () => "http://127.0.0.1:4175", now: () => new Date("2026-12-29T20:00:00Z"),
    async submit({ text }: { text: string }) { link = text.split("\n")[2]!; return "Sent" as const; },
  };
  let original;
  {
    await using store = await session(openSQLiteJoinStore(file));
    const identity = createIdentity({ ...options, store, emails: store.emails });
    await identity.forPrincipal(matt).createSystemInvitation("clara@example.test");
    original = await identity.acceptSystemInvitation(link, clara);
  }
  await using reopened = await session(openSQLiteJoinStore(file));
  const returned = await createIdentity({ ...options, store: reopened, emails: reopened.emails }).findAccount(clara);
  assert.deepEqual(returned, original);
});

test("SQLite keeps the replacement email status when the first submission finishes late", async (t) => {
  await using store = await session(openSQLiteJoinStore(await sqliteFile(t)));
  const matt = { did: "did:plc:fictionalmatt" };
  const firstStarted = Promise.withResolvers<void>();
  const firstOutcome = Promise.withResolvers<"Failed">();
  let submissions = 0;
  const admin = createIdentity({
    store, emails: store.emails, operatorDid: matt.did,
    origin: () => "http://127.0.0.1:4175", now: () => new Date("2026-12-29T20:00:00Z"),
    async submit() {
      if (++submissions > 1) return "Sent";
      firstStarted.resolve();
      return firstOutcome.promise;
    },
  }).forPrincipal(matt);

  const first = admin.createSystemInvitation("bryan@example.test");
  const [id] = await Promise.race([
    firstStarted.promise.then(async () => (await admin.listSystemInvitations()).map((invitation) => invitation.id)),
    first.then(() => assert.fail("The first email should still be in flight")),
  ]);
  try {
    assert.ok(id);
    const replacement = await admin.reissueSystemInvitation(id);
    assert.equal(replacement.id, id);
    assert.equal(replacement.emailStatus, "Sent");
  } finally {
    firstOutcome.resolve("Failed");
    await first;
  }
  assert.equal(await store.emails.read(id, 1), "Failed");
  assert.equal(await store.emails.read(id, 2), "Sent");
  assert.equal((await admin.getSystemInvitation(id)).emailStatus, "Sent");
});

const backends = process.env.CELLS_ATPROTO_TEST === "1" ? ["memory", "SQLite", "AT Protocol"] : ["memory", "SQLite"];
for (const storage of backends) {
  test(`${storage} discovers committed streams and accepts a current version after a stale append`, async (t) => {
    await using sqlite = storage === "SQLite"
      ? await session(openSQLiteStore(await sqliteFile(t)))
      : undefined;
    const store = storage === "AT Protocol" ? openAtprotoStreamStore(atprotoTestConfig()) : sqlite ?? openMemoryStore();
    assert.deepEqual(await store.listStreams(""), []);
    assert.deepEqual(await store.read(orgStream), { version: 0n, events: [] });
    await store.append(orgStream, 0n, created);
    await store.append(dbStream, 0n, database);
    await assert.rejects(store.append(dbStream, 0n, database), VersionConflict);
    const { version } = await store.read(dbStream);
    assert.equal(version, 1n);
    const input = structuredClone(table);
    await store.append(dbStream, version, input);
    Object.assign(input.data, { name: "Changed after append" });
    const saved = await store.read(dbStream);
    assert.deepEqual(saved, { version: 2n, events: [database, table] });
    Object.assign(saved.events[1]!.data, { name: "Changed after read" });
    assert.deepEqual(await store.read(dbStream), { version: 2n, events: [database, table] });
    assert.deepEqual(await store.listStreams("Database-"), [dbStream]);

    await store.append("Literal-%_prefix/one", 0n, created);
    await store.append("Literal-abprefix/two", 0n, created);
    assert.deepEqual(await store.listStreams("Literal-%_prefix/"), ["Literal-%_prefix/one"]);
    assert.deepEqual(await store.listStreams("literal-"), []);
  });
}
