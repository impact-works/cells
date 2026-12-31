import { type AccountCells, SystemInvitationDeliveryUnknown, Unavailable, type Identity, type VerifiedPrincipal } from "@cells/application";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { createReply, toolInputOptions, type ReportFailure } from "./reply.js";
import { registerCellsTools } from "./tools.js";

export interface SystemInvitationConnection {
  startSignIn(path?: "/connect" | "/connect/join"): string;
  principal(): (VerifiedPrincipal & { email?: string }) | undefined;
  signOut(): void;
}

export function createSystemInvitationMcpServer(identity: Identity, connection: SystemInvitationConnection, reportFailure: ReportFailure, cells?: AccountCells) {
  const server = new McpServer({ name: "cells", version: "0.0.0" });
  const operator = () => identity.forPrincipal(connection.principal());
  const reply = createReply(reportFailure, (error) =>
    error instanceof SystemInvitationDeliveryUnknown ? error.message : undefined);

  const setupReply = createReply(reportFailure, () => "Couldn’t finish setting up the Organization.");

  if (cells) {
    async function signedIn() {
      const principal = connection.principal();
      if (!principal || !cells) throw new Unavailable();
      const account = await identity.findAccount(principal.did);
      if (!account || principal !== connection.principal()) throw new Unavailable();
      return cells(account, () => principal === connection.principal(), principal);
    }
    registerCellsTools(server, signedIn, reply, setupReply);
    server.registerTool("read_public_view", {
      description: "Read a published View by its link path without signing in.",
      inputSchema: z.strictObject({ path: z.string().min(1) }, toolInputOptions),
    }, ({ path }) => reply("read_public_view", async () => {
      if (!cells.readPublic) throw new Unavailable();
      return cells.readPublic(path);
    }));
  }
  server.registerTool("sign_in", {
    description: "Open a browser to sign in and approve this assistant connection.",
    inputSchema: z.strictObject({}, toolInputOptions),
  }, () => reply("sign_in", async () => ({ url: connection.startSignIn() })));
  server.registerTool("join", {
    description: "Open a browser to join Cells and approve this assistant connection. Keep the personal System invitation link in the browser.",
    inputSchema: z.strictObject({}, toolInputOptions),
  }, () => reply("join", async () => ({ url: connection.startSignIn("/connect/join") })));
  server.registerTool("get_account", {
    description: "Show the Account and Organizations for this confirmed connection.",
    inputSchema: z.strictObject({}, toolInputOptions),
  }, () => reply("get_account", async () => {
    const principal = connection.principal();
    if (!principal) throw new Unavailable();
    const account = await identity.findAccount(principal.did);
    if (!account) throw new Unavailable();
    const listed = await cells?.(account, () => principal === connection.principal(), principal)
      .query({ type: "ListOrganizations" });
    const organizations = listed?.type === "ListOrganizations" ? listed.organizations : [];
    const details = principal.email ? { id: account.id, email: principal.email } : account;
    return { ...details, organizations, ...(listed?.type === "ListOrganizations" && listed.incomplete && { incomplete: true }) };
  }));
  server.registerTool("sign_out", {
    description: "Sign out of this assistant connection.",
    inputSchema: z.strictObject({}, toolInputOptions),
  }, () => reply("sign_out", async () => {
    connection.signOut();
    return { signedOut: true };
  }));
  server.registerTool("create_system_invitation", {
    description: "As System operator, send a personal System invitation to the recipient’s email address.",
    inputSchema: z.strictObject({ email: z.string() }, toolInputOptions),
  }, ({ email }) => reply("create_system_invitation", async () => ({ ...await operator().createSystemInvitation(email) })));
  server.registerTool("list_system_invitations", {
    description: "List System invitations and their current email status.",
    inputSchema: z.strictObject({}, toolInputOptions),
  }, () => reply("list_system_invitations", async () => ({ invitations: await operator().listSystemInvitations() })));
  server.registerTool("get_system_invitation", {
    description: "Inspect one System invitation and its current email status.",
    inputSchema: z.strictObject({ id: z.string() }, toolInputOptions),
  }, ({ id }) => reply("get_system_invitation", async () => ({ ...await operator().getSystemInvitation(id) })));
  server.registerTool("reissue_system_invitation", {
    description: "Replace a pending or expired System invitation link and send it to the same recipient.",
    inputSchema: z.strictObject({ id: z.string() }, toolInputOptions),
  }, ({ id }) => reply("reissue_system_invitation", async () => ({ ...await operator().reissueSystemInvitation(id) })));
  server.registerTool("revoke_system_invitation", {
    description: "Revoke a pending System invitation so its link can no longer be used.",
    inputSchema: z.strictObject({ id: z.string() }, toolInputOptions),
  }, ({ id }) => reply("revoke_system_invitation", async () => ({ ...await operator().revokeSystemInvitation(id) })));
  return server;
}
