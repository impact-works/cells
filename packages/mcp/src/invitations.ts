import { InvitationDeliveryUnknown, Unavailable, type Identity, type VerifiedPrincipal } from "@cells/application";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import type { ReportFailure } from "./index.js";

export interface InvitationConnection {
  startSignIn(path?: "/connect" | "/connect/join"): string;
  principal(): (VerifiedPrincipal & { email?: string }) | undefined;
  signOut(): void;
}

const input = { error: "Invalid tool arguments" };

export function createInvitationMcpServer(identity: Identity, connection: InvitationConnection, reportFailure: ReportFailure) {
  const server = new McpServer({ name: "cells", version: "0.0.0" });
  const administrator = () => identity.forPrincipal(connection.principal());
  async function reply(operation: string, run: () => Promise<Record<string, unknown>>): Promise<CallToolResult> {
    try {
      const result = await run();
      return { structuredContent: result, content: [{ type: "text", text: JSON.stringify(result) }] };
    } catch (error) {
      let text = "Cells request failed";
      if (error instanceof Unavailable) text = "Unavailable";
      else if (error instanceof InvitationDeliveryUnknown) text = error.message;
      else reportFailure("MCP", operation, error);
      return { isError: true, content: [{ type: "text", text }] };
    }
  }

  server.registerTool("sign_in", {
    description: "Open a browser to sign in and approve this assistant connection.",
    inputSchema: z.strictObject({}, input),
  }, () => reply("sign_in", async () => ({ url: connection.startSignIn() })));
  server.registerTool("join", {
    description: "Open a browser to join Cells and approve this assistant connection. Keep the personal Invitation link in the browser.",
    inputSchema: z.strictObject({}, input),
  }, () => reply("join", async () => ({ url: connection.startSignIn("/connect/join") })));
  server.registerTool("get_account", {
    description: "Show the Account and Organizations for this confirmed connection.",
    inputSchema: z.strictObject({}, input),
  }, () => reply("get_account", async () => {
    const principal = connection.principal();
    if (!principal) throw new Unavailable();
    const account = await identity.findAccount(principal.did);
    if (!account) throw new Unavailable();
    return principal.email ? { id: account.id, email: principal.email, organizations: [] } : { ...account, organizations: [] };
  }));
  server.registerTool("sign_out", {
    description: "Sign out of this assistant connection.",
    inputSchema: z.strictObject({}, input),
  }, () => reply("sign_out", async () => {
    connection.signOut();
    return { signedOut: true };
  }));
  server.registerTool("create_invitation", {
    description: "Send a personal Invitation to the recipient’s email address.",
    inputSchema: z.strictObject({ email: z.string() }, input),
  }, ({ email }) => reply("create_invitation", async () => ({ ...await administrator().createInvitation(email) })));
  server.registerTool("list_invitations", {
    description: "List Invitations and their current email status.",
    inputSchema: z.strictObject({}, input),
  }, () => reply("list_invitations", async () => ({ invitations: await administrator().listInvitations() })));
  server.registerTool("get_invitation", {
    description: "Inspect one Invitation and its current email status.",
    inputSchema: z.strictObject({ id: z.string() }, input),
  }, ({ id }) => reply("get_invitation", async () => ({ ...await administrator().getInvitation(id) })));
  server.registerTool("reissue_invitation", {
    description: "Replace a pending or expired Invitation link and send it to the same recipient.",
    inputSchema: z.strictObject({ id: z.string() }, input),
  }, ({ id }) => reply("reissue_invitation", async () => ({ ...await administrator().reissueInvitation(id) })));
  server.registerTool("revoke_invitation", {
    description: "Revoke a pending Invitation so its link can no longer be used.",
    inputSchema: z.strictObject({ id: z.string() }, input),
  }, ({ id }) => reply("revoke_invitation", async () => ({ ...await administrator().revokeInvitation(id) })));
  return server;
}
