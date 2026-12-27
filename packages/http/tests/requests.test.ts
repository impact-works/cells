import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { test } from "node:test";
import { createTestCells } from "@cells/application/testing";
import { createHttpServer, loopback } from "@cells/http";

test("HTTP only accepts same-origin validated commands for the host Account", async (t) => {
  const cells = createTestCells("colleen");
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
