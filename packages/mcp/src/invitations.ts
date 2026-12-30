import { commandSchema, querySchema, type AccountCells, InvitationDeliveryUnknown, Unavailable, type Identity, type VerifiedPrincipal } from "@cells/application";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { createReply, toolInputOptions, type ReportFailure } from "./reply.js";

export interface InvitationConnection {
  startSignIn(path?: "/connect" | "/connect/join"): string;
  principal(): (VerifiedPrincipal & { email?: string }) | undefined;
  signOut(): void;
}

export function createInvitationMcpServer(identity: Identity, connection: InvitationConnection, reportFailure: ReportFailure, cells?: AccountCells) {
  const server = new McpServer({ name: "cells", version: "0.0.0" });
  const administrator = () => identity.forPrincipal(connection.principal());
  const reply = createReply(reportFailure, (error) =>
    error instanceof InvitationDeliveryUnknown ? error.message : undefined);

  const setupReply = createReply(reportFailure, () => "Couldn’t finish setting up the Organization.");

  if (cells) {
    async function signedIn() {
      const principal = connection.principal();
      if (!principal || !cells) throw new Unavailable();
      const account = await identity.findAccount(principal.did);
      if (!account || principal !== connection.principal()) throw new Unavailable();
      return cells(account, () => principal === connection.principal(), principal);
    }
    for (const schema of commandSchema.options) {
      const { type, ...fields } = schema.shape;
      const kind = type.value;
      if (kind !== "CreateOrganization" && kind !== "CreateDatabase") continue;
      const name = kind === "CreateOrganization" ? "create_organization" : "create_database";
      const respond = kind === "CreateOrganization" ? setupReply : reply;
      server.registerTool(name, {
        description: "Generate a UUID for this request and reuse it on retry. If authorization is needed, open the returned link in the browser.",
        inputSchema: z.strictObject(fields, toolInputOptions),
      }, args => respond(name, async () => (await signedIn()).execute(commandSchema.parse({ ...args, type: kind }))));
    }
    for (const schema of querySchema.options) {
      const { type, ...fields } = schema.shape;
      const kind = type.value;
      if (kind !== "ListOrganizations" && kind !== "ListDatabases" && kind !== "ListTables") continue;
      const name = { ListOrganizations: "list_organizations", ListDatabases: "list_databases", ListTables: "list_tables" }[kind];
      server.registerTool(name, { description: kind, inputSchema: z.strictObject(fields, toolInputOptions) },
        args => reply(name, async () => (await signedIn()).query(querySchema.parse({ ...args, type: kind }))));
    }
  }
  server.registerTool("sign_in", {
    description: "Open a browser to sign in and approve this assistant connection.",
    inputSchema: z.strictObject({}, toolInputOptions),
  }, () => reply("sign_in", async () => ({ url: connection.startSignIn() })));
  server.registerTool("join", {
    description: "Open a browser to join Cells and approve this assistant connection. Keep the personal Invitation link in the browser.",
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
  server.registerTool("create_invitation", {
    description: "Send a personal Invitation to the recipient’s email address.",
    inputSchema: z.strictObject({ email: z.string() }, toolInputOptions),
  }, ({ email }) => reply("create_invitation", async () => ({ ...await administrator().createInvitation(email) })));
  server.registerTool("list_invitations", {
    description: "List Invitations and their current email status.",
    inputSchema: z.strictObject({}, toolInputOptions),
  }, () => reply("list_invitations", async () => ({ invitations: await administrator().listInvitations() })));
  server.registerTool("get_invitation", {
    description: "Inspect one Invitation and its current email status.",
    inputSchema: z.strictObject({ id: z.string() }, toolInputOptions),
  }, ({ id }) => reply("get_invitation", async () => ({ ...await administrator().getInvitation(id) })));
  server.registerTool("reissue_invitation", {
    description: "Replace a pending or expired Invitation link and send it to the same recipient.",
    inputSchema: z.strictObject({ id: z.string() }, toolInputOptions),
  }, ({ id }) => reply("reissue_invitation", async () => ({ ...await administrator().reissueInvitation(id) })));
  server.registerTool("revoke_invitation", {
    description: "Revoke a pending Invitation so its link can no longer be used.",
    inputSchema: z.strictObject({ id: z.string() }, toolInputOptions),
  }, ({ id }) => reply("revoke_invitation", async () => ({ ...await administrator().revokeInvitation(id) })));
  return server;
}
