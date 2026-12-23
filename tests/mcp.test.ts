import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import type { TableView } from "@cells/application";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { ElicitResult } from "@modelcontextprotocol/sdk/types.js";
import { publicRepoFixture, roomsPath } from "./support/public-repo.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMcpServer } from "../packages/local/src/mcp.js";
import { openMcpClient } from "./support/mcp.js";
import type { TestAccount } from "./support/world.js";

async function withStore(run: (connect: (accountId: TestAccount) => ReturnType<typeof openMcpClient>) => Promise<void>) {
  const directory = await mkdtemp(join(tmpdir(), "cells-mcp-protocol-"));
  try {
    await run((accountId) => openMcpClient(join(directory, "cells.sqlite"), accountId));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

const expectedNames = [
  "add_record", "create_database", "create_organization", "create_table",
  "get_publication_status", "list_databases", "list_organizations", "list_tables", "open_table",
  "preview_publication", "publish_view",
];

function tableView(content: unknown): TableView {
  assert.ok(content && typeof content === "object" && "type" in content);
  assert.equal(content.type, "OpenTable");
  return content as TableView;
}

test("MCP discovers typed tools with full ancestry", async () => {
  await withStore(async (connect) => {
    const client = await connect("colleen");
    try {
      const { tools } = await client.listTools();
      const toolNames = tools.map(({ name }) => name);
      assert.deepEqual(toolNames.sort(), expectedNames.sort());

      const fields: Record<string, string[]> = {
        create_organization: ["id", "name"],
        create_database: ["id", "organizationId", "name"],
        create_table: ["id", "organizationId", "databaseId", "name"],
        add_record: ["id", "organizationId", "databaseId", "tableId", "name"],
        list_organizations: [],
        list_databases: ["organizationId"],
        list_tables: ["organizationId", "databaseId"],
        open_table: ["organizationId", "databaseId", "tableId"],
        preview_publication: ["organizationId", "databaseId", "tableId"],
        get_publication_status: ["organizationId", "databaseId", "tableId"],
        publish_view: ["organizationId", "databaseId", "tableId"],
      };
      for (const { name, inputSchema } of tools) {
        assert.equal(inputSchema.type, "object");
        assert.equal(inputSchema.additionalProperties, false);
        assert.deepEqual(Object.keys(inputSchema.properties ?? {}).sort(), fields[name]?.sort());
        assert.deepEqual([...(inputSchema.required ?? [])].sort(), fields[name]);
        for (const property of Object.values(inputSchema.properties ?? {})) {
          assert.ok(property && typeof property === "object" && "type" in property);
          assert.equal(property.type, "string");
        }
      }
    } finally {
      await client.close();
    }
  });
});

test("MCP uses the host Account", async () => {
  await withStore(async (connect) => {
    const organizationId = randomUUID();
    const databaseId = randomUUID();
    const tableId = randomUUID();
    const path = { organizationId, databaseId, tableId };
    const organization = { id: organizationId, name: "Wildflower" };
    const database = { id: databaseId, organizationId, name: "Wildflower Ski Days" };
    const table = { id: tableId, organizationId, databaseId, name: "Kids" };
    const record = { id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", ...path, name: "Sam" };
    const unavailable = { isError: true, content: [{ type: "text", text: "Unavailable" }] };

    let beforeRestart: TableView;
    const colleen = await connect("colleen");
    try {
      for (const [name, args] of [
        ["create_organization", organization], ["create_database", database], ["create_table", table], ["add_record", record],
      ] as const) {
        const result = await colleen.callTool({ name, arguments: args });
        assert.equal(result.isError, undefined, JSON.stringify(result));
        assert.deepEqual(result.structuredContent, { id: args.id });
      }
      assert.deepEqual((await colleen.callTool({
        name: "add_record", arguments: { ...record, id: record.id.toUpperCase() },
      })).structuredContent, { id: record.id });
      const saved = await colleen.callTool({ name: "open_table", arguments: path });
      beforeRestart = tableView(saved.structuredContent);
      const [field] = beforeRestart.fields;
      assert.ok(field);
      assert.deepEqual(beforeRestart.records, [{ id: record.id, values: { [field.id]: "Sam" } }]);

      const wrongPath = { ...path, databaseId: randomUUID() };
      assert.deepEqual(await colleen.callTool({ name: "open_table", arguments: wrongPath }), unavailable);
      assert.deepEqual(await colleen.callTool({ name: "add_record", arguments: { ...record, ...wrongPath } }), unavailable);
    } finally {
      await colleen.close();
    }

    const matt = await connect("matt");
    try {
      const denied = await matt.callTool({ name: "open_table", arguments: path });
      const missing = await matt.callTool({ name: "open_table", arguments: { ...path, tableId: randomUUID() } });
      assert.deepEqual(denied, missing);
      assert.deepEqual(denied, unavailable);
      const actorOverride = await matt.callTool({ name: "open_table", arguments: { ...path, accountId: "colleen" } });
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
        name: "create_organization", arguments: { ...organization, id: randomUUID(), accountId: "colleen" },
      })).isError, true);
      assert.deepEqual((await matt.callTool({ name: "list_organizations" })).structuredContent, {
        type: "ListOrganizations", organizations: [],
      });
    } finally {
      await matt.close();
    }

    const reopened = await connect("colleen");
    try {
      const result = await reopened.callTool({ name: "open_table", arguments: path });
      const afterRestart = tableView(result.structuredContent);
      assert.deepEqual(afterRestart.records, beforeRestart.records);
      assert.deepEqual(afterRestart, beforeRestart);
      assert.deepEqual((await reopened.callTool({ name: "list_organizations" })).structuredContent, {
        type: "ListOrganizations", organizations: [organization],
      });
      assert.deepEqual((await reopened.callTool({ name: "list_databases", arguments: { organizationId } })).structuredContent, {
        type: "ListDatabases", databases: [{ id: databaseId, name: database.name }],
      });
      assert.deepEqual((await reopened.callTool({ name: "list_tables", arguments: { organizationId, databaseId } })).structuredContent, {
        type: "ListTables", tables: [{ id: tableId, name: table.name }],
      });
    } finally {
      await reopened.close();
    }
  });
});

test("MCP reports unexpected tool failures without disclosing private values", async (t) => {
  const secret = "fictional-private-kid-name";
  const server = createMcpServer({
    async publishView() { assert.fail("No publication expected"); },
    async execute() {
      throw Object.assign(new Error(secret), { code: "SQLITE_BUSY" });
    },
    async query() {
      throw Object.assign(new TypeError(secret), { code: secret, name: secret, cause: new Error(secret) });
    },
  });
  const client = new Client({ name: "cells-diagnostics-test", version: "0.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const stderr: string[] = [];
  const write = t.mock.method(process.stderr, "write", (chunk: string | Uint8Array) => {
    stderr.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString());
    return true;
  });
  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    const failedWrite = await client.callTool({
      name: "create_organization", arguments: { id: randomUUID(), name: secret },
    });
    const failedRead = await client.callTool({ name: "list_organizations" });
    const genericError = { isError: true, content: [{ type: "text", text: "Cells request failed" }] };
    assert.deepEqual(failedWrite, genericError);
    assert.deepEqual(failedRead, genericError);
    assert.doesNotMatch(JSON.stringify([failedWrite, failedRead]) + stderr.join(""), new RegExp(secret));
    assert.deepEqual(stderr.join("").trim().split("\n"), [
      "Cells MCP create_organization failed (SQLITE_BUSY)",
      "Cells MCP list_organizations failed (TypeError)",
    ]);
  } finally {
    write.mock.restore();
    await client.close();
    await server.close();
  }
});

test("MCP argument validation does not echo private values or unknown keys", async () => {
  const secret = "fictional-private-kid-name";
  await withStore(async (connect) => {
    const client = await connect("colleen");
    try {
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
    } finally {
      await client.close();
    }
  });
});

test("MCP creation tools reject blank Names", async (t) => {
  await withStore(async (connect) => {
    const client = await connect("colleen");
    const organizationId = randomUUID();
    const databaseId = randomUUID();
    const tableId = randomUUID();
    const path = { organizationId, databaseId, tableId };
    try {
      for (const [tool, args] of [
        ["create_organization", { id: organizationId, name: "Wildflower" }],
        ["create_database", { id: databaseId, organizationId, name: "Wildflower Ski Days" }],
        ["create_table", { id: tableId, organizationId, databaseId, name: "Kids" }],
        ["add_record", { id: randomUUID(), ...path, name: "Sam" }],
      ] as const) {
        const created = await client.callTool({ name: tool, arguments: args });
        assert.deepEqual(created.structuredContent, { id: args.id });
        for (const name of ["", " \t\n\u00a0"]) {
          await t.test(`${tool} rejects a ${name ? "whitespace-only" : "zero-length"} Name`, async () => {
            const result = await client.callTool({ name: tool, arguments: { ...args, id: randomUUID(), name } });
            assert.equal(result.isError, true, JSON.stringify(result));
            assert.equal(result.structuredContent, undefined);
          });
        }
      }
    } finally {
      await client.close();
    }
  });
});

function runStdio(file: string, input = "") {
  const script = fileURLToPath(new URL("../packages/local/src/stdio.ts", import.meta.url));
  const result = spawnSync(process.execPath, ["--import", "tsx", script, file, "colleen"], {
    env: { ...process.env, CELLS_STORAGE: "sqlite" },
    input, encoding: "utf8", timeout: 5_000,
  });
  assert.ifError(result.error);
  return result;
}

test("MCP stdio reports startup failures by SQLite code without disclosing private values", async () => {
  const secret = "fictional-private-kid-name";
  const directory = await mkdtemp(join(tmpdir(), "cells-mcp-startup-"));
  try {
    const corruptFile = join(directory, `${secret}.sqlite`);
    await writeFile(corruptFile, secret);
    for (const [file, code] of [
      [join(directory, secret, "cells.sqlite"), "SQLITE_CANTOPEN"],
      [corruptFile, "SQLITE_NOTADB"],
    ] as const) {
      const result = runStdio(file);
      assert.equal(result.status, 1);
      assert.equal(result.stdout, "");
      assert.doesNotMatch(result.stderr, new RegExp(secret));
      assert.equal(result.stderr.trim(), `Cells MCP startup failed (${code})`);
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("MCP stdio reports malformed transport input without disclosing private values", async () => {
  const secret = "fictional-private-kid-name";
  const directory = await mkdtemp(join(tmpdir(), "cells-mcp-transport-"));
  try {
    const result = runStdio(join(directory, "cells.sqlite"), `${secret}\n`);
    assert.equal(result.status, 0);
    assert.equal(result.stdout, "");
    assert.doesNotMatch(result.stderr, new RegExp(secret));
    assert.equal(result.stderr.trim(), "Cells MCP transport failed (SyntaxError)");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("MCP publication accepts only the full View path", async () => {
  await withStore(async (connect) => {
    const client = await connect("matt");
    try {
      const { tools } = await client.listTools();
      const publish = tools.find(({ name }) => name === "publish_view");
      assert.ok(publish, "publish_view must be discoverable");
      assert.deepEqual(Object.keys(publish.inputSchema.properties ?? {}).sort(), [
        "databaseId", "organizationId", "tableId",
      ]);
      assert.equal(publish.inputSchema.additionalProperties, false);
    } finally {
      await client.close();
    }
  });
});

test("MCP requires explicit confirmation and discards an interrupted review", async (t) => {
  const repo = await publicRepoFixture();
  t.after(() => repo.close());
  const directory = await mkdtemp(join(tmpdir(), "cells-mcp-approval-"));
  const file = join(directory, "cells.sqlite");
  let response: ElicitResult;
  let interruption: ReturnType<typeof Promise.withResolvers<void>> | undefined;
  let prompts = 0;
  const client = await openMcpClient(file, "matt", { repo, async elicit(params) {
    assert.equal(params.mode, "form");
    assert.deepEqual(params.requestedSchema.properties, { publish: { type: "boolean", title: "Publish" } });
    prompts++;
    if (interruption) {
      interruption.resolve();
      return new Promise(() => undefined);
    }
    return response;
  } });
  try {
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
    const answers: ElicitResult[] = [
      { action: "decline" }, { action: "cancel" }, { action: "accept" },
      { action: "accept", content: {} }, { action: "accept", content: { publish: false } },
      { action: "accept", content: { publish: "true" } },
      { action: "accept", content: { publish: true, extra: true } },
    ];
    for (const answer of answers) {
      response = answer;
      assert.deepEqual((await call("publish_view")).structuredContent, { type: "PublicationCancelled" });
    }
    const beforeDrop = prompts;
    assert.equal(beforeDrop, answers.length);
    interruption = Promise.withResolvers<void>();
    const lost = call("publish_view");
    await interruption.promise;
    const rejected = assert.rejects(lost);
    await client.close();
    await rejected;
    assert.equal(prompts, beforeDrop + 1);
    const observer = await openMcpClient(file, "matt", { repo });
    try {
      const { structuredContent: status } = await observer.callTool({ name: "get_publication_status", arguments: roomsPath });
      assert.ok(status && typeof status === "object" && "phase" in status);
      assert.equal(status.phase, "Private");
      assert.equal(repo.controls.writeRequests, 0);
    } finally {
      await observer.close();
    }
  } finally {
    await client.close();
    await rm(directory, { recursive: true, force: true });
  }
});
