import { approval } from "@cells/application/review";
import { commandSchema, querySchema, tablePathSchema, Unavailable, type AccountCells } from "@cells/application";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { type createReply, toolInputOptions } from "./reply.js";

export function registerCellsTools(
  server: McpServer,
  signedIn: () => Promise<ReturnType<AccountCells>>,
  reply: ReturnType<typeof createReply>,
  setupReply = reply,
) {
  const commands = {
    CreateOrganization: ["create_organization", "Create an Organization using a new UUID. If authorization is needed, open the returned link in the browser."],
    CreateDatabase: ["create_database", "Create a Database in an Organization using a new UUID."],
    CreateTable: ["create_table", "Create a Table with a Text Primary field called Name using a new UUID."],
    AddRecord: ["add_record", "Add a record with a Name value to a Table using a new UUID. The Name can be empty."],
    EditCell: ["edit_cell", "Edit a Name Cell using a new edit UUID. An empty value clears the Name."],
  } as const;
  for (const schema of commandSchema.options) {
    const { type: kind, ...fields } = schema.shape;
    const type = kind.value;
    const [name, description] = commands[type];
    const respond = type === "CreateOrganization" ? setupReply : reply;
    server.registerTool(name, {
      description: `${description} Reuse the ID when retrying the same request.`,
      inputSchema: z.strictObject(fields, toolInputOptions),
    }, (args) => respond(name, async () => (await signedIn()).execute(commandSchema.parse({ ...args, type }))));
  }

  const queries = {
    ListOrganizations: ["list_organizations", "List the Organizations available to this Account."],
    ListDatabases: ["list_databases", "List the Databases in an Organization."],
    ListTables: ["list_tables", "Return a Database’s name and list its Tables."],
    OpenTable: ["open_table", "Read a Table’s Fields and records by its full parent path."],
    PreviewPublication: ["preview_publication", "Read the authorised publication summary for a Table’s Default View."],
    GetPublicationStatus: ["get_publication_status", "Check the public decision, verified link and delivery progress for a Table’s Default View."],
  } as const;
  for (const schema of querySchema.options) {
    const { type: kind, ...fields } = schema.shape;
    const type = kind.value;
    const [name, description] = queries[type];
    server.registerTool(name, { description, inputSchema: z.strictObject(fields, toolInputOptions) }, (args) =>
      reply(name, async () => (await signedIn()).query(querySchema.parse({ ...args, type }))));
  }

  server.registerTool("publish_view", {
    description: "Make a Table’s Default View public after the user confirms a fresh summary. If authorization is needed, open the returned link in the browser.",
    inputSchema: z.strictObject(tablePathSchema.shape, toolInputOptions),
  }, (args, { signal }) => reply("publish_view", async () => {
    const cells = await signedIn();
    if (!cells.publishView) throw new Unavailable();
    const status = await cells.query({ type: "GetPublicationStatus", ...args });
    if (status.type !== "GetPublicationStatus") throw new Error("Unexpected publication status");
    if (status.phase !== "Private") return { type: "ViewMadePublic" };
    const preview = await cells.query({ type: "PreviewPublication", ...args });
    if (preview.type !== "PreviewPublication") throw new Error("Unexpected publication preview");
    const capability = server.server.getClientCapabilities()?.elicitation;
    if (!capability || (!capability.form && capability.url)) {
      return {
        type: "UseCells",
        message: `Open ${preview.organizationName} → ${preview.databaseName} → ${preview.tableName} in Cells and choose Publish.`,
      };
    }

    const answer = await server.server.elicitInput({
      mode: "form",
      message: `Publish the ${preview.tableName} Default View?\n\n${preview.organizationName} · ${preview.databaseName}\n\n${preview.message}`,
      requestedSchema: {
        type: "object",
        properties: { publish: { type: "boolean", title: "Publish" } },
        required: ["publish"],
      },
    }, { signal, timeout: 60_000 }).catch(() => undefined);
    if (signal.aborted || answer?.action !== "accept" || answer.content?.publish !== true || Object.keys(answer.content).length !== 1) {
      return { type: "PublicationCancelled" };
    }
    return cells.publishView(approval(preview));
  }));
}
