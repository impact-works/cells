import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TableView } from "@cells/application";
import { openMcpClient } from "./support/mcp.js";
import type { TestAccount } from "./support/world.js";

async function withStore(run: (connect: (accountId: TestAccount) => ReturnType<typeof openMcpClient>) => Promise<void>) {
  const directory = await mkdtemp(join(tmpdir(), "cells-mcp-protocol-"));
  try {
    await run((accountId) => openMcpClient(join(directory, "cells.sqlite"), accountId));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

const expectedNames = [
  "add_record", "create_database", "create_organization", "create_table",
  "list_databases", "list_organizations", "list_tables", "open_table",
];

function tableView(content: unknown): TableView {
  assert.ok(content && typeof content === "object" && "type" in content);
  assert.equal(content.type, "OpenTable");
  return content as TableView;
}

test("MCP discovers eight typed tools with full ancestry", async () => {
  await withStore(async (connect) => {
    const client = await connect("colleen");
    try {
      const { tools } = await client.listTools();
      const toolNames = tools.map(({ name }) => name);
      assert.deepEqual(toolNames.sort(), expectedNames.sort());

      const fields: Record<string, string[]> = {
        create_organization: ["id", "name"],
        create_database: ["id", "organizationId", "name"],
        create_table: ["id", "organizationId", "databaseId", "name"],
        add_record: ["id", "organizationId", "databaseId", "tableId", "name"],
        list_organizations: [],
        list_databases: ["organizationId"],
        list_tables: ["organizationId", "databaseId"],
        open_table: ["organizationId", "databaseId", "tableId"],
      };
      for (const { name, inputSchema } of tools) {
        assert.equal(inputSchema.type, "object");
        assert.equal(inputSchema.additionalProperties, false);
        assert.deepEqual(Object.keys(inputSchema.properties ?? {}).sort(), fields[name]?.sort());
        assert.deepEqual([...(inputSchema.required ?? [])].sort(), fields[name]);
        for (const property of Object.values(inputSchema.properties ?? {})) {
          assert.ok(property && typeof property === "object" && "type" in property);
          assert.equal(property.type, "string");
        }
      }
    } finally {
      await client.close();
    }
  });
});

test("MCP uses the host Account", async () => {
  await withStore(async (connect) => {
    const organizationId = randomUUID();
    const databaseId = randomUUID();
    const tableId = randomUUID();
    const path = { organizationId, databaseId, tableId };
    const organization = { id: organizationId, name: "Wildflower" };
    const database = { id: databaseId, organizationId, name: "Wildflower Ski Days" };
    const table = { id: tableId, organizationId, databaseId, name: "Kids" };
    const record = { id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", ...path, name: "Sam" };
    const unavailable = { isError: true, content: [{ type: "text", text: "Unavailable" }] };

    let beforeRestart: TableView;
    const colleen = await connect("colleen");
    try {
      for (const [name, args] of [
        ["create_organization", organization], ["create_database", database], ["create_table", table], ["add_record", record],
      ] as const) {
        const result = await colleen.callTool({ name, arguments: args });
        assert.equal(result.isError, undefined, JSON.stringify(result));
        assert.deepEqual(result.structuredContent, { id: args.id });
      }
      assert.deepEqual((await colleen.callTool({
        name: "add_record", arguments: { ...record, id: record.id.toUpperCase() },
      })).structuredContent, { id: record.id });
      const saved = await colleen.callTool({ name: "open_table", arguments: path });
      beforeRestart = tableView(saved.structuredContent);
      const [field] = beforeRestart.fields;
      assert.ok(field);
      assert.deepEqual(beforeRestart.records, [{ id: record.id, values: { [field.id]: "Sam" } }]);

      const wrongPath = { ...path, databaseId: randomUUID() };
      assert.deepEqual(await colleen.callTool({ name: "open_table", arguments: wrongPath }), unavailable);
      assert.deepEqual(await colleen.callTool({ name: "add_record", arguments: { ...record, ...wrongPath } }), unavailable);
    } finally {
      await colleen.close();
    }

    const matt = await connect("matt");
    try {
      const denied = await matt.callTool({ name: "open_table", arguments: path });
      const missing = await matt.callTool({ name: "open_table", arguments: { ...path, tableId: randomUUID() } });
      assert.deepEqual(denied, missing);
      assert.deepEqual(denied, unavailable);
      const actorOverride = await matt.callTool({ name: "open_table", arguments: { ...path, accountId: "colleen" } });
      assert.equal(actorOverride.isError, true);
      assert.equal(actorOverride.structuredContent, undefined);
      assert.doesNotMatch(JSON.stringify(actorOverride), /Wildflower|Kids|Sam/);

      for (const [name, args] of [
        ["list_databases", { organizationId }],
        ["list_tables", { organizationId, databaseId }],
        ["open_table", path],
        ["create_database", database],
        ["create_table", table],
        ["add_record", record],
        ["add_record", { ...record, id: randomUUID() }],
      ] as const) {
        const denied = await matt.callTool({ name, arguments: args });
        const missing = await matt.callTool({ name, arguments: { ...args, organizationId: randomUUID() } });
        assert.deepEqual(denied, missing);
        assert.deepEqual(denied, unavailable);
      }
      assert.deepEqual(await matt.callTool({
        name: "create_organization", arguments: organization,
      }), unavailable);
      assert.equal((await matt.callTool({
        name: "create_organization", arguments: { ...organization, id: randomUUID(), accountId: "colleen" },
      })).isError, true);
      assert.deepEqual((await matt.callTool({ name: "list_organizations" })).structuredContent, {
        type: "ListOrganizations", organizations: [],
      });
    } finally {
      await matt.close();
    }

    const reopened = await connect("colleen");
    try {
      const result = await reopened.callTool({ name: "open_table", arguments: path });
      const afterRestart = tableView(result.structuredContent);
      assert.deepEqual(afterRestart.records, beforeRestart.records);
      assert.deepEqual(afterRestart, beforeRestart);
      assert.deepEqual((await reopened.callTool({ name: "list_organizations" })).structuredContent, {
        type: "ListOrganizations", organizations: [organization],
      });
      assert.deepEqual((await reopened.callTool({ name: "list_databases", arguments: { organizationId } })).structuredContent, {
        type: "ListDatabases", databases: [{ id: databaseId, name: database.name }],
      });
      assert.deepEqual((await reopened.callTool({ name: "list_tables", arguments: { organizationId, databaseId } })).structuredContent, {
        type: "ListTables", tables: [{ id: tableId, name: table.name }],
      });
    } finally {
      await reopened.close();
    }
  });
});
