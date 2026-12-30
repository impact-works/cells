import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { openAtprotoStreamStore } from "@cells/storage/atproto";
import { openGroupHost } from "@cells/host";
import { approve, provision, localProof } from "../host/src/provision.js";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { chromium } from "playwright";
import { loadConfig, saveConfig } from "../host/src/group-host.js";
import { importJWK } from "jose";
import { groupHostProof } from "../host/src/group-host-oauth.js";
import { databaseStream } from "@cells/application";

test("a founder can create and read private history on the local Group Host", async t => {
  const directory = await mkdtemp(tmpdir() + "/cells-founder-");
  t.after(() => rm(directory, { recursive: true, force: true }));
  const response = await fetch("http://127.0.0.1:2583/xrpc/com.atproto.server.createSession", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: "bryan.test", password: "cells-demo-bryan" }),
  });
  assert.equal(response.status, 200);
  const { did, accessJwt } = await response.json();
  const connection = await provision("Wildflower", did, localProof(accessJwt));
  assert.equal(connection.member, did);
  assert.equal(connection.scope.includes("repo:"), false);
  const file = directory + "/grant";
  await writeFile(file, JSON.stringify(connection), { mode: 0o600 });
  const { atproto } = await openGroupHost(file);
  const store = openAtprotoStreamStore(atproto);
  const id = randomUUID();
  const event = { type: "OrganizationCreated" as const, data: { id, name: "Wildflower", accountId: randomUUID() } };
  await store.append("Organization-" + id, 0n, event);
  assert.deepEqual((await store.read("Organization-" + id)).events, [event]);
  const { repo, collection, space, origin } = connection;
  const databaseId = randomUUID();
  await store.append(databaseStream({ organizationId: id, databaseId }), 0n, {
    type: "DatabaseCreated", data: { id: databaseId, name: "Early", organizationId: id, accountId: event.data.accountId },
  });
  for (const [location, type] of [
    [space, collection], [`at:space/${repo}/org.atgrp.meta/self`, "org.atgrp.about"],
    [`at:space/${repo}/org.atgrp.members/self`, "org.atgrp.membership"],
  ] as const) {
    const result = await fetch(origin + "/xrpc/com.atproto.space.listRecords?" + new URLSearchParams({
      space: location, repo, collection: type,
    }));
    assert.equal(result.status, 401);
    const body = await result.text();
    assert.doesNotMatch(body, /Wildflower/);
    assert.ok(!body.includes(did));
  }
  const legacy = await independent(repo, space, did, accessJwt);
  assert.deepEqual(legacy.databases, [{ id: databaseId, name: "Early", accountId: event.data.accountId, tables: [] }]);
  assert.deepEqual(legacy.organization, { id, name: "Wildflower" });
});

const run = promisify(execFile);
const home = "http://127.0.0.1:4175";
const inbox = "http://127.0.0.1:8025/api/v1/";

async function invitation(address: string) {
  const response = await fetch(inbox + "messages");
  const { messages } = await response.json();
  const message = messages.find((m: { To: { Address: string }[] }) => m.To[0]?.Address === address);
  assert.ok(message, "Missing Invitation");
  const { Text } = await (await fetch(inbox + "message/" + message.ID)).json();
  return Text.split("\n")[2].trim();
}

async function independent(repo: string, space: string, did: string, jwt: string) {
  const root = await mkdtemp(tmpdir() + "/cells-reader-");
  try {
    const file = root + "/read-only";
    await saveConfig(file, await approve(repo, space, did, localProof(jwt), true));
    const { stdout } = await run(process.execPath, [
      "--import", "tsx", "packages/acceptance/support/organization-reader.ts", file,
    ], { env: { HOME: root } });
    return JSON.parse(stdout);
  } finally { await rm(root, { recursive: true, force: true }); }
}

test("two founders, browser and assistant, restart and a fresh reader", async t => {
  const root = await mkdtemp(tmpdir() + "/cells-installation-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const email = "clara-" + randomUUID() + "@example.test";
  const password = "fictional-" + randomUUID();
  const name = "Wildflower " + randomUUID().slice(0, 6);
  const database = name + " Ski Days";

  async function start() {
    const client = new Client({ name: "test", version: "1" });
    await client.connect(new StdioClientTransport({
      command: process.execPath, args: ["--import", "tsx", "scripts/organizations.mjs", "serve-test"],
      env: { PATH: process.env.PATH!, HOME: root, CELLS_TEST_EMAIL: email, CELLS_SYSTEM_ADMIN_DID: admin },
    }));
    t.after(() => client.close());
    return client;
  }

  async function login(identifier: string, password: string) {
    const response = await fetch("http://127.0.0.1:2583/xrpc/com.atproto.server.createSession", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ identifier, password }),
    });
    assert.equal(response.status, 200);
    return response.json();
  }
  const admin = (await login("matt.test", "cells-demo-matt")).did;
  let client = await start();
  const browser = await chromium.launch({ executablePath: process.env.CELLS_CHROMIUM_EXECUTABLE });
  t.after(() => browser.close());
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  async function create(entity: string, name: string) {
    await page.getByRole("button", { name: "Create " + entity }).click();
    await page.getByLabel("Name", { exact: true }).fill(name);
    await click("Create");
  }
  async function tool(name: string, args = {}, denied = false) {
    const result = await client.callTool({ name, arguments: args });
    assert.equal(Boolean(result.isError), denied, name);
    return result.structuredContent as Record<string, unknown>;
  }

  await page.goto(await invitation(email));
  await click("Continue with email");
  await page.getByLabel("Password").fill(password);
  await click("Join Cells");
  await page.getByText("No Organizations yet").waitFor();
  const { account } = await (await page.request.get(home + "/api/account")).json();
  assert.deepEqual(Object.keys(account).sort(), ["email", "id"]);
  await create("Organization", name);
  await page.getByText("No Databases yet").waitFor();
  const organizationId = new URL(page.url()).pathname.split("/")[2]!;
  await create("Database", database);
  await page.getByRole("link", { name: database }).click();
  await page.getByText("No Tables yet").waitFor();
  const url = page.url();
  const databaseId = new URL(url).pathname.split("/")[4]!;
  await page.goto(home);
  await click("Sign out");
  await page.getByLabel("Email").waitFor();
  await client.close();

  const project = process.env.CELLS_TEST_PROJECT;
  if (project) {
    assert.match(project, /^cells-008-test-[0-9a-f-]+$/);
    const compose = ["compose", "-p", project, "-f", "demo/organizations.compose.yaml"];
    await run("docker", [...compose, "down"]);
    await run("docker", [...compose, "up", "--wait", "--wait-timeout", "90"]);
  }
  const { did, accessJwt } = await login(email, password);
  const grantFile = root + "/.cells/organizations/join.sqlite.organizations/" + organizationId + ".json";
  const grant = await loadConfig(grantFile);
  const discovered = await independent(grant.repo, grant.space, did, accessJwt);
  assert.deepEqual(discovered, {
    organization: { id: organizationId, name },
    databases: [{ id: databaseId, name: database, accountId: account.id, did, tables: [] }],
  });

  client = await start();
  await page.goto(home);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await click("Sign in");
  await page.getByRole("link", { name: database }).click();
  await page.getByText("No Tables yet").waitFor();
  assert.equal(page.url(), url);
  const opened = await context.newPage();
  await opened.goto(url);
  await opened.getByText("No Tables yet").waitFor();
  const draft = await context.newPage();
  await draft.goto(home);
  await draft.getByRole("button", { name: "Create Organization" }).click();
  await draft.getByLabel("Name", { exact: true }).fill("Clara’s unfinished form");

  await page.goto(String((await tool("sign_in")).url));
  await page.getByLabel("Handle or email").fill(email);
  await page.getByLabel("Password").fill(password);
  await click("Sign in");
  await click("Approve connection");
  await page.getByText("Connection approved").waitFor();
  const path = { organizationId, databaseId };
  assert.deepEqual(await tool("list_tables", path), { type: "ListTables", databaseName: database, tables: [] });
  await page.goto(await invitation("bryan@example.test"));
  await click("Continue with an existing AT Protocol account");
  await page.getByLabel("Handle", { exact: true }).fill("bryan.test");
  await page.getByLabel("Demo password").fill("cells-demo-bryan");
  await click("Sign in");
  await click("Join Cells");
  await page.getByText("No Organizations yet").waitFor();
  await draft.getByRole("dialog").waitFor({ state: "detached", timeout: 3000 });
  assert.ok(!(await draft.locator("body").innerText()).includes(email));
  assert.ok(!(await draft.locator("body").innerText()).includes(name));
  await page.reload();
  await page.getByText("No Organizations yet").waitFor();
  await page.goto(url);
  await page.getByText("Database unavailable").waitFor();
  await page.goto(home);
  await create("Organization", name);
  await page.getByText("No Databases yet").waitFor();
  const bryanId = new URL(page.url()).pathname.split("/")[2]!;
  assert.notEqual(bryanId, organizationId);
  assert.equal(await page.locator("nav a").count(), 1);
  await opened.getByText("No Tables yet").waitFor({ state: "detached", timeout: 3000 });
  assert.ok(!(await opened.locator("body").innerText()).includes(database));
  await tool("list_databases", { organizationId: bryanId }, true);
  assert.deepEqual((await tool("list_organizations")).organizations, [{ id: organizationId, name }]);
  assert.equal((await tool("list_tables", path)).databaseName, database);

  const current = await loadConfig(grantFile);
  const key = await importJWK(current.key, "ES256");
  assert.ok(key instanceof CryptoKey);
  const { kty, crv, x, y } = current.key;
  const revoke = groupHostProof(key, { kty, crv, x, y });
  const revoked = await revoke(new Request(current.origin + "/oauth/revoke", {
    method: "POST", body: new URLSearchParams({ client_id: current.clientId, token: current.refreshToken }),
  }));
  assert.ok(revoked.ok);
  await tool("list_tables", path, true);
  assert.deepEqual((await tool("list_organizations")).organizations, []);
  const other = { id: randomUUID(), name: "Clara’s other Organization" };
  assert.deepEqual(await tool("create_organization", other), { id: other.id });
  assert.deepEqual(await tool("create_organization", other), { id: other.id });
  const second = { organizationId: other.id, id: randomUUID(), name: "Second Database" };
  assert.deepEqual(await tool("create_database", second), { id: second.id });
  assert.deepEqual((await tool("get_account")).organizations, [other]);
  await tool("sign_out");
  await tool("list_tables", path, true);

  await page.route("**/api/query", route => route.fulfill({ status: 503 }));
  await page.goto(home);
  await page.getByText("Couldn’t open Cells").waitFor();
  await page.getByRole("button", { name: "Sign out" }).click({ timeout: 2000 });
  await page.getByLabel("Email").waitFor();
});
