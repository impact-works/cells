import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { test } from "node:test";
import { createHttpServer } from "@cells/http";
import { createMcpServer } from "@cells/mcp";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { reportFailure } from "../src/diagnostics.js";

test("HTTP logs unexpected errors without disclosing private values", async (t) => {
  const secret = "fictional-private-kid-name";
  const server = createHttpServer({
    async publishView() { assert.fail("No publication expected"); },
    async execute() {
      throw new Error(secret, { cause: Object.assign(new Error(secret), { code: "SQLITE_BUSY" }) });
    },
    async query() {
      throw Object.assign(new TypeError(secret), { code: secret });
    },
  }, { index: Buffer.alloc(0), assets: new Map() }, reportFailure);
  server.listen(0, "127.0.0.1");
  await once(server, "listening", { signal: AbortSignal.timeout(3_000) });
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const origin = `http://127.0.0.1:${address.port}`;
  const stderr: string[] = [];
  const write = t.mock.method(process.stderr, "write", (chunk: string | Uint8Array) => {
    stderr.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString());
    return true;
  });
  try {
    for (const [path, payload] of [
      ["execute", { type: "CreateOrganization", id: randomUUID(), name: secret }],
      ["query", { type: "ListOrganizations" }],
    ] as const) {
      const response = await fetch(`${origin}/api/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: origin },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(3_000),
      });
      assert.equal(response.status, 500);
      assert.deepEqual(await response.json(), { error: "Request failed" });
    }
    assert.deepEqual(stderr.join("").trim().split("\n"), [
      "Cells HTTP execute failed (SQLITE_BUSY)",
      "Cells HTTP query failed (TypeError)",
    ]);
  } finally {
    write.mock.restore();
  }
});

test("MCP reports unexpected tool failures without disclosing private values", async (t) => {
  const secret = "fictional-private-kid-name";
  const server = createMcpServer({
    async publishView() { assert.fail("No publication expected"); },
    async execute() {
      throw Object.assign(new Error(secret), { code: "SQLITE_BUSY" });
    },
    async query() {
      throw Object.assign(new TypeError(secret), { code: secret, name: secret, cause: new Error(secret) });
    },
  }, reportFailure);
  const client = new Client({ name: "cells-diagnostics-test", version: "0.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const stderr: string[] = [];
  const write = t.mock.method(process.stderr, "write", (chunk: string | Uint8Array) => {
    stderr.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString());
    return true;
  });
  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    const failedWrite = await client.callTool({
      name: "create_organization", arguments: { id: randomUUID(), name: secret },
    });
    const failedRead = await client.callTool({ name: "list_organizations" });
    const genericError = { isError: true, content: [{ type: "text", text: "Cells request failed" }] };
    assert.deepEqual(failedWrite, genericError);
    assert.deepEqual(failedRead, genericError);
    assert.doesNotMatch(JSON.stringify([failedWrite, failedRead]) + stderr.join(""), new RegExp(secret));
    assert.deepEqual(stderr.join("").trim().split("\n"), [
      "Cells MCP create_organization failed (SQLITE_BUSY)",
      "Cells MCP list_organizations failed (TypeError)",
    ]);
  } finally {
    write.mock.restore();
    await client.close();
    await server.close();
  }
});
