import { ConflictingId, type Cells } from "@cells/application";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerCellsTools } from "./tools.js";
import { createReply, type ReportFailure } from "./reply.js";

export type { ReportFailure } from "./reply.js";

export function createMcpServer(cells: Cells, reportFailure: ReportFailure): McpServer {
  const reply = createReply(reportFailure, (error) =>
    error instanceof ConflictingId ? "ID already used for a different request" : undefined);

  const server = new McpServer({ name: "cells", version: "0.0.0" });

  registerCellsTools(server, async () => cells, reply);
  return server;
}

export { createSystemInvitationMcpServer, type SystemInvitationConnection } from "./invitations.js";
