import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Unavailable, type Query, type ReadModel } from "@cells/application";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type { PrivateTableDriver, TestAccount } from "./world.js";

export async function openMcpClient(file: string, accountId: TestAccount): Promise<Client> {
  const client = new Client({ name: "cells-test", version: "0.0.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["--import", "tsx", fileURLToPath(new URL("../../packages/local/src/stdio.ts", import.meta.url)), file, accountId],
  });
  try {
    await client.connect(transport);
    return client;
  } catch (error) {
    await transport.close();
    throw error;
  }
}

export async function mcpDriver(): Promise<PrivateTableDriver> {
  const directory = await mkdtemp(join(tmpdir(), "cells-mcp-"));
  const file = join(directory, "cells.sqlite");
  let accountId: TestAccount = "colleen";
  let client: Client;
  try {
    client = await openMcpClient(file, accountId);
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }

  async function call(name: string, args?: Record<string, unknown>) {
    const result = await client.callTool({ name, arguments: args });
    if (result.isError) {
      const content = result.content;
      if (Array.isArray(content) && content.length === 1 && content[0].type === "text" && content[0].text === "Unavailable") {
        throw new Unavailable();
      }
      assert.fail(`${name} failed: ${JSON.stringify(result)}`);
    }
    assert.ok(result.structuredContent && typeof result.structuredContent === "object", `${name} did not return structured content`);
    return result.structuredContent;
  }

  async function create(tool: string, name: string, path: Record<string, string> = {}) {
    const id = randomUUID();
    assert.deepEqual(await call(tool, { ...path, id, name }), { id });
    return id;
  }

  async function read<Type extends Query["type"]>(tool: string, type: Type, path?: Record<string, string>) {
    const result = await call(tool, path);
    assert.ok("type" in result);
    assert.equal(result.type, type);
    return result as Extract<ReadModel, { type: Type }>;
  }

  async function reopen(as: TestAccount) {
    await client.close();
    client = await openMcpClient(file, as);
    accountId = as;
  }

  return {
    useAccount: reopen,
    createOrganization: (name) => create("create_organization", name),
    createDatabase: (path, name) => create("create_database", name, path),
    createTable: (path, name) => create("create_table", name, path),
    addRecord: (path, name) => create("add_record", name, path),
    async listOrganizations() {
      return (await read("list_organizations", "ListOrganizations")).organizations;
    },
    async listDatabases(path) {
      return (await read("list_databases", "ListDatabases", path)).databases;
    },
    async listTables(path) {
      return (await read("list_tables", "ListTables", path)).tables;
    },
    async openTable(path) {
      try {
        return await read("open_table", "OpenTable", path);
      } catch (error) {
        if (error instanceof Unavailable) return { type: "Unavailable" };
        throw error;
      }
    },
    restart: () => reopen(accountId),
    async close() {
      try {
        await client.close();
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    },
  };
}
