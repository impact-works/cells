import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";
import { createTestCells } from "@cells/application/testing";
import { createMcpServer } from "@cells/mcp";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

async function connect(t: TestContext, accountId: string) {
  const server = createMcpServer(createTestCells(accountId), () => assert.fail("Unexpected MCP failure"));
  const client = new Client({ name: "cells-schema-test", version: "0.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  t.after(async () => {
    await client.close();
    await server.close();
  });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  return client;
}

test("MCP discovers typed tools with full ancestry", async (t) => {
  const client = await connect(t, "colleen");
  const { tools } = await client.listTools();
  const fields: Record<string, string[]> = {
    create_organization: ["id", "name"],
    create_database: ["id", "organizationId", "name"],
    create_table: ["id", "organizationId", "databaseId", "name"],
    add_record: ["id", "organizationId", "databaseId", "tableId", "name"],
    edit_cell: ["id", "organizationId", "databaseId", "tableId", "recordId", "fieldId", "value"],
    list_organizations: [],
    list_databases: ["organizationId"],
    list_tables: ["organizationId", "databaseId"],
    open_table: ["organizationId", "databaseId", "tableId"],
    preview_publication: ["organizationId", "databaseId", "tableId"],
    get_publication_status: ["organizationId", "databaseId", "tableId"],
    publish_view: ["organizationId", "databaseId", "tableId"],
  };
  assert.deepEqual(tools.map(({ name }) => name).sort(), Object.keys(fields).sort());
  for (const { name, inputSchema } of tools) {
    assert.equal(inputSchema.type, "object");
    assert.equal(inputSchema.additionalProperties, false);
    const expected = fields[name]!.toSorted();
    assert.deepEqual(Object.keys(inputSchema.properties ?? {}).sort(), expected);
    assert.deepEqual(inputSchema.required?.toSorted() ?? [], expected);
    for (const property of Object.values(inputSchema.properties ?? {})) {
      assert.ok(property && typeof property === "object" && "type" in property);
      assert.equal(property.type, "string");
    }
  }
});

test("MCP argument validation does not echo private values or unknown keys", async (t) => {
  const client = await connect(t, "colleen");
  const secret = "fictional-private-kid-name";
  for (const args of [
    { id: secret, name: secret },
    { id: randomUUID(), name: { label: secret } },
    { id: randomUUID(), name: secret, [secret]: "unexpected field" },
  ]) {
    const result = await client.callTool({ name: "create_organization", arguments: args });
    assert.equal(result.isError, true);
    assert.doesNotMatch(JSON.stringify(result), new RegExp(secret));
  }
  assert.deepEqual((await client.callTool({ name: "list_organizations" })).structuredContent, {
    type: "ListOrganizations", organizations: [],
  });
});

test("MCP publication accepts only the full View path", async (t) => {
  const client = await connect(t, "matt");
  const { tools } = await client.listTools();
  const publish = tools.find(({ name }) => name === "publish_view");
  assert.ok(publish, "publish_view must be discoverable");
  assert.deepEqual(Object.keys(publish.inputSchema.properties ?? {}).sort(), [
    "databaseId", "organizationId", "tableId",
  ]);
  assert.equal(publish.inputSchema.additionalProperties, false);
});
