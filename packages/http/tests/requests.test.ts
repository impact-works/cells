import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { test } from "node:test";
import { Unavailable } from "@cells/application";
import { createTestCells } from "@cells/application/testing";
import { createHttpServer, createJoinHttpServer, loopback } from "@cells/http";

test("HTTP only accepts same-origin validated commands for the host Account", async (t) => {
  const cells = createTestCells("clara");
  const server = createHttpServer(cells, { index: Buffer.alloc(0), assets: new Map() },
    () => assert.fail("Unexpected HTTP failure"));
  server.listen(0, loopback);
  await once(server, "listening");
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const origin = `http://${loopback}:${address.port}`;
  const valid = { type: "CreateOrganization", id: randomUUID(), name: "Wildflower" };
  async function send(path: string, payload: object, requestOrigin?: string) {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (requestOrigin) headers.Origin = requestOrigin;
    return fetch(origin + path, { method: "POST", headers, body: JSON.stringify(payload) });
  }
  assert.equal((await send("/api/execute", valid, "https://example.com")).status, 403);
  assert.equal((await send("/api/execute", valid)).status, 403);
  assert.equal((await send("/api/execute", { ...valid, accountId: "matt" }, origin)).status, 400);
  assert.equal((await send("/api/query", { type: "ListOrganizations", accountId: "matt" }, origin)).status, 400);
  assert.deepEqual(await cells.query({ type: "ListOrganizations" }), { type: "ListOrganizations", organizations: [] });
});

test("Join HTTP only accepts same-origin session writes and exposes no System invitation administration", async (t) => {
  const verified: string[] = [];
  const diagnostic: unknown[][] = [];
  const outage = new TypeError("fictional private provider error");
  const server = createJoinHttpServer({
    async verify(challenge, identifier) {
      if (identifier === "denied.example.test") throw new Unavailable();
      if (identifier === "unreachable.example.test") throw outage;
      verified.push(challenge);
      return { handle: identifier, did: "did:plc:fictionalmatt", review: "fictional-review" };
    },
    review() { assert.fail("This test has no browser Account"); },
    confirm() { assert.fail("A foreign origin cannot confirm a connection"); },
  }, {
    async inspectSystemInvitation() { assert.fail("This test has no participant System invitation"); },
    async acceptSystemInvitation() { assert.fail("This test has no participant System invitation"); },
    async signIn() { assert.fail("This test has no participant Account"); },
  }, { index: Buffer.from("<head></head>"), assets: new Map() }, (...args) => diagnostic.push(args));
  server.listen(0, loopback);
  await once(server, "listening");
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const origin = `http://${loopback}:${address.port}`;
  const challenge = "fictional-challenge";
  const credentials = { challenge, identifier: "matt.example.test", password: "fictional-password" };
  function post(path: string, body: object, requestOrigin: string) {
    return fetch(origin + path, {
      method: "POST", headers: { "Content-Type": "application/json", Origin: requestOrigin }, body: JSON.stringify(body),
    });
  }
  assert.equal((await post("/api/session/verify", credentials, "https://example.test")).status, 403);
  assert.equal((await post("/api/session/confirm", { challenge, review: "fictional-review" }, "https://example.test")).status, 403);
  assert.equal((await post("/api/session/verify", credentials, origin)).status, 200);
  assert.deepEqual(verified, [challenge]);
  const denied = await post("/api/session/verify", { ...credentials, identifier: "denied.example.test" }, origin);
  assert.equal(denied.status, 403);
  assert.deepEqual(diagnostic, []);
  const failed = await post("/api/session/verify", { ...credentials, identifier: "unreachable.example.test" }, origin);
  assert.equal(failed.status, 500);
  assert.deepEqual(await failed.json(), { error: "Could not sign in to this connection" });
  assert.deepEqual(diagnostic, [["HTTP", "session verify", outage]]);
  for (const path of ["/api/invitations", "/api/execute", "/api/query"]) {
    assert.equal((await post(path, { type: "CreateSystemInvitation", email: "clara@example.test" }, origin)).status, 404);
  }
});
