import { commandSchema, querySchema, ConflictingId, Unavailable, type Cells } from "@cells/application";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { reportFailure } from "./diagnostics.js";

// The SDK sends validation messages to clients. Zod's default strict-object
// message includes unrecognized keys supplied by the caller.
const toolInputOptions = { error: "Invalid tool arguments" };

async function reply(operation: string, run: () => Promise<Record<string, unknown>>): Promise<CallToolResult> {
  try {
    const result = await run();
    return { structuredContent: result, content: [{ type: "text", text: JSON.stringify(result) }] };
  } catch (error) {
    let text = "Cells request failed";
    if (error instanceof Unavailable) text = "Unavailable";
    else if (error instanceof ConflictingId) text = "ID already used for a different creation";
    else reportFailure("MCP", operation, error);
    return { isError: true, content: [{ type: "text", text }] };
  }
}

export function createMcpServer(cells: Pick<Cells, "execute" | "query">): McpServer {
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
      inputSchema: z.strictObject(fields, toolInputOptions),
    }, (args) => reply(name, () => cells.execute(commandSchema.parse({ ...args, type }))));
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
    if (type === "PreviewPublication" || type === "GetPublicationStatus") continue;
    const [name, description] = queries[type];
    server.registerTool(name, { description, inputSchema: z.strictObject(fields, toolInputOptions) }, (args) =>
      reply(name, () => cells.query(querySchema.parse({ ...args, type }))));
  }

  return server;
}
