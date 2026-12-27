import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { openCells, openCellsOnStore } from "@cells/host";
import { openMemoryStore } from "@cells/storage/memory";
import { session } from "../../../scripts/test-resources.js";
import { approve, bindings, rooms, waitFor } from "@cells/publishing/testing/rooms";
import { organization, publicRepoFixture, roomsPath, type PublicRepoFixture } from "@cells/publishing/testing";

const { organizationId, databaseId, tableId } = roomsPath;

test("delivery finds a committed Room after the append reply and recovery read fail", async () => {
  await using repo = await session(publicRepoFixture());
  const store = openMemoryStore();
  const lostReply = new Error("Lost append reply");
  let dropReply = false;
  let unreachable = false;
  await using host = await session(openCellsOnStore({
    ...store,
    async append(...args) {
      await store.append(...args);
      if (dropReply && args[2].type === "RecordAdded") {
        unreachable = true;
        throw lostReply;
      }
    },
    async read(stream) {
      if (unreachable) throw new Error("Storage unreachable");
      return store.read(stream);
    },
    async close() {},
  }, {
    accountId: "matt", preconfiguredOrganization: organization,
    publishing: { ...bindings(repo.destination), writeFetch: repo.writeFetch },
  }));
  const f = await rooms(host);
  await f.add("Gallery");
  await approve(f);
  await waitFor(async () => (await f.status()).phase === "Published");

  dropReply = true;
  await assert.rejects(f.add("Pottery studio"), (error) => error === lostReply);
  unreachable = false;
  await waitFor(async () => (await f.status()).phase === "Published");
  assert.match(await repo.yaml(), /Pottery studio/);
});

test("a personal AT Protocol connection cannot be promoted to a public publishing host", async () => {
  const publishing = bindings();
  const mustNotConnect: typeof fetch = async () => assert.fail("An invalid host must fail before I/O");
  await assert.rejects(openCells({
    accountId: "matt", preconfiguredOrganization: organization,
    atproto: {
      pds: publishing.destination.origin, repo: publishing.destination.repo,
      space: `at:space/${publishing.destination.repo}/demo`, collection: "dev.cells.event", authenticatedFetch: mustNotConnect,
    },
    publishing: { ...publishing, writeFetch: mustNotConnect },
  }), /requires a Group Host configuration/);
});

async function approveHostedPublication(t: TestContext, repo: PublicRepoFixture, {
  configured = organization, path = roomsPath, writeFetch = repo.writeFetch,
} = {}) {
  const resources = new AsyncDisposableStack();
  t.after(() => resources.disposeAsync());
  resources.defer(() => repo.close());
  const host = await openCells({
    accountId: "matt", preconfiguredOrganization: configured,
    publishing: { path, destination: repo.destination, writeFetch },
  });
  resources.defer(() => host.close());
  const f = await rooms(host);
  await f.add("Gallery");
  await approve(f);
  return f;
}

test("mixed-case host configuration publishes and verifies the canonical Rooms View", async (t) => {
  const repo = await publicRepoFixture();
  const { status } = await approveHostedPublication(t, repo, {
    configured: { ...organization, id: organizationId.toUpperCase() },
    path: { organizationId, databaseId: databaseId.toUpperCase(), tableId: tableId.toUpperCase() },
  });
  await waitFor(async () => (await status()).phase === "Published");
  assert.match(await repo.yaml(), /Gallery/);
});

test("a denied public grant reports one sanitized diagnostic per failure episode", async (t) => {
  const repo = await publicRepoFixture();
  const errors = t.mock.method(console, "error", () => {});
  let denials = 0;
  let denialStatus: 401 | 403 | undefined = 403;
  const { status, add } = await approveHostedPublication(t, repo, {
    async writeFetch(input, init) {
      if (denialStatus === undefined) return repo.writeFetch(input, init);
      denials++;
      return new Response("fictional-private-diagnostic", { status: denialStatus });
    },
  });
  await waitFor(async () => denials >= 2 && (await status()).retrying);
  assert.equal((await status()).completedRevision, null);
  const diagnostic = ["Cells publication could not write to the public repository. Check the Group Host write grant."];
  const reported = () => errors.mock.calls.map(({ arguments: args }) => args);
  assert.deepEqual(reported(), [diagnostic]);

  denialStatus = undefined;
  await waitFor(async () => (await status()).phase === "Published");
  const priorDenials = denials;
  denialStatus = 401;
  await add("Pottery studio");
  await waitFor(async () => denials >= priorDenials + 2 && (await status()).retrying);
  assert.equal((await status()).phase, "Update pending");
  assert.deepEqual(reported(), [diagnostic, diagnostic]);
});

test("temporary public write outages recover without a grant diagnostic", async (t) => {
  const repo = await publicRepoFixture();
  const errors = t.mock.method(console, "error", () => {});
  repo.controls.blocked = true;
  const { status } = await approveHostedPublication(t, repo);
  await waitFor(async () => (await status()).retrying);
  assert.equal((await status()).completedRevision, null);
  repo.controls.blocked = false;
  await waitFor(async () => (await status()).phase === "Published");
  assert.equal(errors.mock.callCount(), 0);
});
