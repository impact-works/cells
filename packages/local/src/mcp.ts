import { commandSchema, querySchema, ConflictingId, Unavailable, type Cells } from "@cells/application";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

async function reply(run: () => Promise<Record<string, unknown>>): Promise<CallToolResult> {
  try {
    const result = await run();
    return { structuredContent: result, content: [{ type: "text", text: JSON.stringify(result) }] };
  } catch (error) {
    const text = error instanceof Unavailable || error instanceof ConflictingId
      ? error.message
      : "Cells request failed";
    return { isError: true, content: [{ type: "text", text }] };
  }
}

export function createMcpServer(cells: Cells): McpServer {
  const server = new McpServer({ name: "cells", version: "0.0.0" });

  const commands = {
    CreateOrganization: ["create_organization", "Create an Organization using a new UUID."],
    CreateDatabase: ["create_database", "Create a Database in an Organization using a new UUID."],
    CreateTable: ["create_table", "Create a Table with a Text Primary field called Name using a new UUID."],
    AddRecord: ["add_record", "Add a record with a Name value to a Table using a new UUID."],
  } as const;
  for (const schema of commandSchema.options) {
    const { type: kind, ...fields } = schema.shape;
    const type = kind.value;
    const [name, description] = commands[type];
    server.registerTool(name, {
      description: `${description} Reuse the ID when retrying the same creation.`,
      inputSchema: z.strictObject(fields),
    }, (args) => reply(() => cells.execute(commandSchema.parse({ ...args, type }))));
  }

  const queries = {
    ListOrganizations: ["list_organizations", "List the Organizations available to this Account."],
    ListDatabases: ["list_databases", "List the Databases in an Organization."],
    ListTables: ["list_tables", "List the Tables in a Database."],
    OpenTable: ["open_table", "Read a Table’s Fields and records by its full parent path."],
  } as const;
  for (const schema of querySchema.options) {
    const { type: kind, ...fields } = schema.shape;
    const type = kind.value;
    const [name, description] = queries[type];
    server.registerTool(name, { description, inputSchema: z.strictObject(fields) }, (args) =>
      reply(() => cells.query(querySchema.parse({ ...args, type }))));
  }

  return server;
}
