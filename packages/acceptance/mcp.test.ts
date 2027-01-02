import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { assistant, testClient } from "./support/assistant.js";
import { createCells, createIdentity } from "@cells/application";
import { listenCells } from "@cells/host";
import { openMemoryStore, openMemorySystemInvitationEmails } from "@cells/storage/memory";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import type { TableView } from "@cells/application";
import type { ElicitResult } from "@modelcontextprotocol/sdk/types.js";
import { publicRepoFixture, roomsPath } from "@cells/publishing/testing";
import { openMcpClient } from "./support/mcp.js";
import type { TestAccount } from "./support/world.js";
import { session, testDirectory } from "../../scripts/test-resources.js";

async function connectToStore(t: TestContext) {
  const file = join(await testDirectory(t, "cells-mcp-protocol-"), "cells.sqlite");
  return (accountId: TestAccount) => session(openMcpClient(file, accountId));
}

const secret = "fictional-private-kid-name";

function roster() {
  const organizationId = randomUUID();
  const databaseId = randomUUID();
  const tableId = randomUUID();
  const path = { organizationId, databaseId, tableId };
  const organization = { id: organizationId, name: "Wildflower" };
  const database = { id: databaseId, organizationId, name: "Wildflower Ski Days" };
  const table = { id: tableId, organizationId, databaseId, name: "Kids" };
  const record = { id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", ...path, name: "Sam" };
  const commands = [
    ["create_organization", organization], ["create_database", database], ["create_table", table], ["add_record", record],
  ] as const;
  return { organizationId, databaseId, tableId, path, organization, database, table, record, commands };
}

function tableView(content: unknown): TableView {
  assert.ok(content && typeof content === "object" && "type" in content);
  assert.equal(content.type, "OpenTable");
  return content as TableView;
}

test("MCP uses the host Account", async (t) => {
  const connect = await connectToStore(t);
  const { organizationId, databaseId, tableId, path, organization, database, table, record, commands } = roster();
  const unavailable = { isError: true, content: [{ type: "text", text: "Unavailable" }] };

  let beforeRestart: TableView;
  let edit: { id: string; recordId: string; fieldId: string; value: string } & typeof path;
  {
    await using clara = await connect("clara");
    for (const [name, args] of commands) {
      const result = await clara.callTool({ name, arguments: args });
      assert.equal(result.isError, undefined, JSON.stringify(result));
      assert.deepEqual(result.structuredContent, { id: args.id });
    }
    assert.deepEqual((await clara.callTool({
      name: "add_record", arguments: { ...record, id: record.id.toUpperCase() },
    })).structuredContent, { id: record.id });
    const saved = await clara.callTool({ name: "open_table", arguments: path });
    const original = tableView(saved.structuredContent);
    const [field] = original.fields;
    assert.ok(field);
    assert.deepEqual(original.records, [{ id: record.id, values: { [field.id]: "Sam" } }]);
    edit = { ...path, id: randomUUID(), recordId: record.id, fieldId: field.id, value: "" };
    const result = await clara.callTool({ name: "edit_cell", arguments: edit });
    assert.equal(result.isError, undefined, JSON.stringify(result));
    assert.deepEqual(result.structuredContent, { id: edit.id });
    beforeRestart = tableView((await clara.callTool({ name: "open_table", arguments: path })).structuredContent);
    assert.deepEqual(beforeRestart.records, [{ id: record.id, values: { [field.id]: "" } }]);

    const wrongPath = { ...path, databaseId: randomUUID() };
    assert.deepEqual(await clara.callTool({ name: "open_table", arguments: wrongPath }), unavailable);
    assert.deepEqual(await clara.callTool({ name: "add_record", arguments: { ...record, ...wrongPath } }), unavailable);
    assert.deepEqual(await clara.callTool({ name: "edit_cell", arguments: { ...edit, ...wrongPath } }), unavailable);
  }

  {
    await using matt = await connect("matt");
    const denied = await matt.callTool({ name: "open_table", arguments: path });
    const missing = await matt.callTool({ name: "open_table", arguments: { ...path, tableId: randomUUID() } });
    assert.deepEqual(denied, missing);
    assert.deepEqual(denied, unavailable);
    const actorOverride = await matt.callTool({ name: "open_table", arguments: { ...path, accountId: "clara" } });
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
      ["edit_cell", edit],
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
      name: "create_organization", arguments: { ...organization, id: randomUUID(), accountId: "clara" },
    })).isError, true);
    assert.deepEqual((await matt.callTool({ name: "list_organizations" })).structuredContent, {
      type: "ListOrganizations", organizations: [],
    });
  }

  await using reopened = await connect("clara");
  const result = await reopened.callTool({ name: "open_table", arguments: path });
  const afterRestart = tableView(result.structuredContent);
  assert.deepEqual(afterRestart, beforeRestart);
  assert.deepEqual((await reopened.callTool({ name: "list_organizations" })).structuredContent, {
    type: "ListOrganizations", organizations: [organization],
  });
  assert.deepEqual((await reopened.callTool({ name: "list_databases", arguments: { organizationId } })).structuredContent, {
    type: "ListDatabases", databases: [{ id: databaseId, name: database.name }],
  });
  assert.deepEqual((await reopened.callTool({ name: "list_tables", arguments: { organizationId, databaseId } })).structuredContent, {
    type: "ListTables", databaseName: database.name, tables: [{ id: tableId, name: table.name }],
  });
});

test("MCP accepts blank record Names and rejects them for Organization, Database and Table", async (t) => {
  const connect = await connectToStore(t);
  await using client = await connect("clara");
  for (const [tool, args] of roster().commands) {
    const created = await client.callTool({ name: tool, arguments: args });
    assert.deepEqual(created.structuredContent, { id: args.id });
    for (const name of ["", " \t\n\u00a0"]) {
      await t.test(`${tool} handles a ${name ? "whitespace-only" : "zero-length"} Name`, async () => {
        const id = randomUUID();
        const result = await client.callTool({ name: tool, arguments: { ...args, id, name } });
        if (tool === "add_record") {
          assert.deepEqual(result.structuredContent, { id });
        } else {
          assert.equal(result.isError, true, JSON.stringify(result));
          assert.equal(result.structuredContent, undefined);
        }
      });
    }
  }
});

function runHost(file: string) {
  const script = fileURLToPath(import.meta.resolve("./support/publishing-host.ts"));
  const result = spawnSync(process.execPath, ["--import", "tsx", script, file, "clara", "mcp"], {
    env: { ...process.env, CELLS_STORAGE: "sqlite" },
    encoding: "utf8", timeout: 5_000,
  });
  assert.ifError(result.error);
  return result;
}

test("MCP host reports startup failures by SQLite code without disclosing private values", async (t) => {
  const directory = await testDirectory(t, "cells-mcp-startup-");
  const corruptFile = join(directory, `${secret}.sqlite`);
  await writeFile(corruptFile, secret);
  for (const [file, code] of [
    [join(directory, secret, "cells.sqlite"), "SQLITE_CANTOPEN"],
    [corruptFile, "SQLITE_NOTADB"],
  ] as const) {
    const result = runHost(file);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.doesNotMatch(result.stderr, new RegExp(secret));
    assert.equal(result.stderr.trim(), `Cells MCP startup failed (${code})`);
  }
});

test("MCP requires explicit confirmation and discards an interrupted review", async (t) => {
  await using repo = await session(publicRepoFixture());
  const directory = await testDirectory(t, "cells-mcp-approval-");
  const file = join(directory, "cells.sqlite");
  let response: ElicitResult;
  let interruption: ReturnType<typeof Promise.withResolvers<void>> | undefined;
  let prompts = 0;
  const answers: ElicitResult[] = [
    { action: "decline" }, { action: "cancel" }, { action: "accept" },
    { action: "accept", content: {} }, { action: "accept", content: { publish: false } },
    { action: "accept", content: { publish: "true" } },
    { action: "accept", content: { publish: true, extra: true } },
  ];
  let rejected: Promise<void>;
  {
    await using client = await session(openMcpClient(file, "matt", { repo, async elicit(params) {
      assert.equal(params.mode, "form");
      assert.deepEqual(params.requestedSchema.properties, { publish: { type: "boolean", title: "Publish" } });
      prompts++;
      if (interruption) {
        interruption.resolve();
        return new Promise(() => undefined);
      }
      return response;
    } }));
    const { organizationId, databaseId, tableId } = roomsPath;
    async function call(name: string, args: Record<string, unknown> = roomsPath) {
      return client.callTool({ name, arguments: args });
    }
    assert.deepEqual((await call("create_database", { organizationId, id: databaseId, name: "606 Arts Space" }))
      .structuredContent, { id: databaseId });
    assert.deepEqual((await call("create_table", { organizationId, databaseId, id: tableId, name: "Rooms" }))
      .structuredContent, { id: tableId });
    assert.equal((await call("publish_view", { ...roomsPath, publish: true })).isError, true);
    assert.equal(prompts, 0);
    for (const answer of answers) {
      response = answer;
      assert.deepEqual((await call("publish_view")).structuredContent, { type: "PublicationCancelled" });
    }
    assert.equal(prompts, answers.length);
    interruption = Promise.withResolvers<void>();
    const lost = call("publish_view");
    await interruption.promise;
    rejected = assert.rejects(lost);
  }
  await rejected;
  assert.equal(prompts, answers.length + 1);
  await using observer = await session(openMcpClient(file, "matt", { repo }));
  const { structuredContent: status } = await observer.callTool({ name: "get_publication_status", arguments: roomsPath });
  assert.ok(status && typeof status === "object" && "phase" in status);
  assert.equal(status.phase, "Private");
  assert.equal(repo.controls.writeRequests, 0);
});

test("a connected assistant edits Hills while other Accounts and anonymous readers stay outside Kids", async t => {
  const browser = "http://127.0.0.1:4175";
  const matt = { did: "did:plc:matt", handle: "admin.test" };
  let link = "";
  const identity = createIdentity({ store: openMemoryStore(), operatorDid: matt.did, now: () => new Date(),
    origin: () => browser, emails: openMemorySystemInvitationEmails(),
    async submit(message) { link = message.text.split("\n")[2]!; return "Sent"; } });
  async function join(name: string) {
    await identity.forPrincipal(matt).createSystemInvitation(name + "@example.test");
    return identity.acceptSystemInvitation(link, "did:plc:" + name);
  }
  const clara = await join("clara");
  const bryan = await join("bryan");
  const store = openMemoryStore();
  const path = { organizationId: randomUUID(), databaseId: randomUUID() };
  const hills = { ...path, tableId: randomUUID() }, kids = { ...path, tableId: randomUUID() };
  const app = createCells({ accountId: clara.id, store, newId: randomUUID });
  await app.execute({ type: "CreateOrganization", id: path.organizationId, name: "Wildflower" });
  await app.execute({ type: "CreateDatabase", id: path.databaseId, organizationId: path.organizationId, name: "Ski Days" });
  await app.execute({ type: "CreateTable", ...path, id: hills.tableId, name: "Hills" });
  await app.execute({ type: "CreateTable", ...path, id: kids.tableId, name: "Kids" });
  const recordId = randomUUID();
  await app.execute({ type: "AddRecord", ...hills, id: recordId, name: "Pine Ridge" });
  const table = await app.query({ type: "OpenTable", ...hills });
  assert.equal(table.type, "OpenTable");
  const fieldId = table.fields[0]!.id;
  const view = { name: "Hills", publisher: "Wildflower", uri: "at://did:plc:group/social.cells.view/hills",
    origin: browser, collection: "social.cells.wildflower.views.hills", rows: [{ id: "abc", name: "Pine Hill" }] };
  const cells = Object.assign(({ id }: { id: string }) => createCells({ accountId: id, store, newId: randomUUID }), {
    async readPublic() { return view; },
  });
  const connector = await listenCells({ frontend: { index: Buffer.alloc(0), assets: new Map() }, port: 0, clients: [testClient], cells, identity });
  t.after(connector.close);
  async function connect(person: {did: string; email: string} | {did: string; handle: string}) {
    const client = assistant(connector.origin);
    t.after(client.close);
    const challenge = (await client.handoff()).hash.slice(1);
    const { id } = await identity.signIn(person.did);
    await client.finish(connector.access.finish(challenge, { ...person, id }));
    return client;
  }
  const owner = await connect({ did: clara.did, email: "clara@example.test" });
  const other = await connect({ did: bryan.did, handle: "bryan.test" });
  const operator = await connect(matt);
  const edit = { ...hills, fieldId, recordId };
  assert.ok(!(await owner.tool("edit_cell", { ...edit, id: randomUUID(), value: "Pine Hill" })).isError);
  assert.ok((await other.tool("edit_cell", { ...edit, id: randomUUID(), value: "Denied" })).isError);
  assert.match(JSON.stringify((await owner.tool("open_table", hills)).structuredContent), /Pine Hill/);
  for (const client of [operator, other]) assert.ok((await client.tool("open_table", kids)).isError);
  const visitor = new Client({ name: "visitor", version: "1" });
  t.after(() => visitor.close());
  await visitor.connect(new StreamableHTTPClientTransport(new URL("/mcp?public", connector.origin)));
  assert.deepEqual((await visitor.listTools()).tools.map(tool => tool.name), ["read_public_view"]);
  const read = { name: "read_public_view", arguments: { path: "/wildflower/views/hills" } };
  assert.deepEqual((await visitor.callTool(read)).structuredContent, view);
});
