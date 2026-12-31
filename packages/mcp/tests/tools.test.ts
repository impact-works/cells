import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";
import { createCells, createIdentity, Unavailable, type VerifiedPrincipal } from "@cells/application";
import { createTestCells, openMemoryStore } from "@cells/application/testing";
import { createInvitationMcpServer, createMcpServer } from "@cells/mcp";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

async function connect(t: TestContext, accountId: string) {
  return connectServer(t, createMcpServer(createTestCells(accountId), () => assert.fail("Unexpected MCP failure")));
}

async function connectServer(t: TestContext, server: McpServer) {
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
  const client = await connect(t, "clara");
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
  const client = await connect(t, "clara");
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

test("System invitations require the connected System operator", async (t) => {
  const administratorDid = "did:plc:fictionalmatt";
  const email = "clara@example.test";
  const store = openMemoryStore();
  const diagnostic: unknown[][] = [];
  const outage = Object.assign(new Error("fictional private SQLite location"), { code: "SQLITE_BUSY" });
  let storeUnavailable = false;
  let principal: (VerifiedPrincipal & { email?: string }) | undefined;
  let personalLink = "";
  const identity = createIdentity({
    store: {
      ...store,
      async listStreams(prefix) {
        if (storeUnavailable) throw outage;
        return store.listStreams(prefix);
      },
    }, administratorDid,
    now: () => new Date("2026-12-29T20:00:00Z"), origin: () => "http://127.0.0.1:4175",
    emails: { async read() { return "Sent"; }, async record() {} },
    async submit({ text }) { personalLink = text.split("\n")[2]!; return "Sent"; },
  });
  const client = await connectServer(t, createInvitationMcpServer(identity, {
    startSignIn: () => "http://127.0.0.1:4175/connect",
    principal: () => principal,
    signOut() { principal = undefined; },
  }, (...args) => diagnostic.push(args)));
  const call = (name: string, args?: Record<string, string>) => client.callTool({ name, arguments: args });
  assert.ok((await client.listTools()).tools.some(({ name }) => name === "list_system_invitations"));
  for (const did of [undefined, "did:plc:fictionalbryan"]) {
    principal = did ? { did } : undefined;
    for (const [name, args] of [
      ["create_system_invitation", { email }], ["list_system_invitations", {}], ["get_system_invitation", { id: randomUUID() }],
    ] as const) {
      assert.equal((await call(name, args)).isError, true, name);
    }
  }
  principal = { did: administratorDid };
  const forged = await call("create_system_invitation", { email, [administratorDid]: administratorDid });
  assert.equal(forged.isError, true);
  assert.ok(!JSON.stringify(forged).includes(administratorDid));
  const created = await call("create_system_invitation", { email });
  assert.equal(created.isError, undefined);
  const summary = created.structuredContent;
  assert.ok(summary && typeof summary === "object" && "id" in summary);
  const { id } = summary;
  assert.ok(typeof id === "string");
  const listed = await call("list_system_invitations");
  const detail = await call("get_system_invitation", { id });
  assert.deepEqual(listed.structuredContent, { invitations: [detail.structuredContent] });
  assert.deepEqual(detail.structuredContent, {
    id, email, status: "Pending", expiresAt: "2027-01-05T20:00:00.000Z", emailStatus: "Sent",
  });
  const secret = new URL(personalLink).hash.slice(1);
  const [event] = (await store.read(`Invitation-${id}`)).events;
  assert.equal(event?.type, "InvitationCreated");
  assert.ok(secret && !JSON.stringify(event).includes(secret));
  const reply = JSON.stringify([created, listed, detail]);
  for (const privateValue of [personalLink, secret, event.data.verifier, administratorDid]) {
    assert.ok(!reply.includes(privateValue), "An Invitation reply exposed a private value");
  }
  principal = { did: "did:plc:fictionalbryan" };
  for (const name of ["reissue_system_invitation", "revoke_system_invitation"]) {
    assert.deepEqual(await call(name, { id }), {
      isError: true, content: [{ type: "text", text: "Unavailable" }],
    });
  }
  principal = { did: administratorDid };
  assert.deepEqual(diagnostic, []);
  storeUnavailable = true;
  assert.deepEqual(await call("list_system_invitations"), {
    isError: true, content: [{ type: "text", text: "Cells request failed" }],
  });
  assert.deepEqual(diagnostic, [["MCP", "list_system_invitations", outage]]);
  storeUnavailable = false;
  principal = { did: "did:plc:fictionalclara", email };
  const account = await identity.acceptInvitation(personalLink, principal.did);
  const view = { id: account.id, email, organizations: [] };
  const shown = await call("get_account");
  assert.deepEqual(shown.structuredContent, view);
  assert.deepEqual(shown.content, [{ type: "text", text: JSON.stringify(view) }]);
  assert.deepEqual((await call("sign_out")).structuredContent, { signedOut: true });
  assert.equal((await call("get_account")).isError, true);
});

test("the connected Account controls Table access while public Views need no connection", async t => {
  let principal: VerifiedPrincipal | undefined;
  const administratorDid = "did:plc:matt";
  const identityStore = openMemoryStore();
  let link = "";
  const identity = createIdentity({
    store: identityStore, administratorDid, now: () => new Date(), origin: () => "http://127.0.0.1:4175",
    emails: { async read() { return "Sent"; }, async record() {} },
    async submit(message) { link = message.text.split("\n")[2]!; return "Sent"; },
  });
  async function join(name: string) {
    await identity.forPrincipal({ did: administratorDid }).createInvitation(name + "@example.test");
    return identity.acceptInvitation(link, "did:plc:" + name);
  }
  const clara = await join("clara");
  const bryan = await join("bryan");
  const store = openMemoryStore();
  const path = { organizationId: randomUUID(), databaseId: randomUUID() };
  const app = createCells({ accountId: clara.id, store, newId: randomUUID });
  await app.execute({ type: "CreateOrganization", id: path.organizationId, name: "Wildflower" });
  await app.execute({ type: "CreateDatabase", id: path.databaseId, organizationId: path.organizationId, name: "Ski Days" });
  const view = {
    name: "Hills", publisher: "Wildflower", uri: "at://did:plc:group/social.cells.view/hills",
    origin: "http://127.0.0.1:2584", collection: "social.cells.wildflower.views.hills",
    rows: [{ id: "abc", name: "Pine Ridge" }],
  };
  const cells = Object.assign(({ id }: { id: string }) => createCells({ accountId: id, store, newId: randomUUID }), {
    async readPublic(path: string) {
      if (path !== "/wildflower/views/hills") throw new Unavailable();
      return view;
    },
  });
  const client = await connectServer(t, createInvitationMcpServer(identity, {
    startSignIn: () => assert.fail(), principal: () => principal, signOut() { principal = undefined; },
  }, () => assert.fail(), cells));
  const call = (name: string, args: Record<string, string>) => client.callTool({ name, arguments: args });
  const table = { ...path, tableId: randomUUID() };
  principal = clara;
  assert.deepEqual((await call("create_table", { ...path, id: table.tableId, name: "Kids" })).structuredContent,
    { id: table.tableId });
  const id = randomUUID();
  assert.deepEqual((await call("add_record", { ...table, id, name: "Sam" })).structuredContent, { id });
  assert.match(JSON.stringify((await call("open_table", table)).structuredContent), /Sam/);
  principal = bryan;
  assert.equal((await call("open_table", table)).isError, true);
  assert.equal((await call("add_record", { ...table, id: randomUUID(), name: "Taylor" })).isError, true);
  await call("sign_out", {});
  assert.equal((await call("open_table", table)).isError, true);
  assert.deepEqual((await call("read_public_view", { path: "/wildflower/views/hills" })).structuredContent, view);
});
