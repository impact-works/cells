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
import { chromium, type Page } from "playwright";
import { loadConfig, saveConfig } from "../host/src/group-host.js";
import { importJWK } from "jose";
import { groupHostProof } from "../host/src/group-host-oauth.js";
import { databaseStream } from "@cells/application";

test("a founder can create and read private history on the local Group Host", async t => {
  const directory = await mkdtemp(tmpdir() + "/cells-founder-");
  t.after(() => rm(directory, { recursive: true, force: true }));
  const response = await fetch("http://127.0.0.1:2583/xrpc/com.atproto.server.createSession", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: "bryan.test", password: "test" }),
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
  const event = { type: "OrganizationCreated" as const, data: { id, name: "Wildflower", accountId: randomUUID(), creatorDid: did } };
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
  const history = await independent(repo, space, did, accessJwt);
  assert.deepEqual(history.databases, [{ id: databaseId, name: "Early", accountId: event.data.accountId, did, tables: [] }]);
  assert.deepEqual(history.organization, { id, name: "Wildflower" });
});

const run = promisify(execFile);
const home = "http://127.0.0.1:4175";
const inbox = "http://127.0.0.1:8025/api/v1/";

async function invitation(address: string) {
  const response = await fetch(inbox + "messages");
  const { messages } = await response.json();
  const message = messages.find((m: { To: { Address: string }[] }) => m.To[0]?.Address === address);
  assert.ok(message, "Missing System invitation");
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

  async function start(external = false) {
    const client = new Client({ name: "test", version: "1" });
    await client.connect(new StdioClientTransport({
      command: process.execPath, args: ["--import", "tsx", "packages/host/src/join.ts", "--mcp"],
      env: { PATH: process.env.PATH!, HOME: root, CELLS_DATA_DIR: root, CELLS_SYSTEM_OPERATOR_DID: operator,
        CELLS_JOIN_OAUTH: external ? "1" : "0" },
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
  const operator = (await login("matt.test", "test")).did;
  let client = await start();
  const browser = await chromium.launch({ executablePath: process.env.CELLS_CHROMIUM_EXECUTABLE });
  t.after(() => browser.close());
  const context = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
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

  async function providerConsent(handle: string, password: string) {
    await page.waitForURL("http://localhost:2583/**");
    const credential = page.locator('input[type="password"]');
    const authorize = page.getByRole("button", { name: "Authorize", exact: true });
    await credential.or(authorize).first().waitFor();
    if (await credential.isVisible()) {
      assert.ok(await page.locator("input").evaluateAll((inputs, handle) =>
        inputs.some(input => (input as HTMLInputElement).value === handle), handle));
      await credential.fill(password);
      await click("Sign in");
    }
    await authorize.click();
    await page.waitForURL(home + "/**");
  }
  async function existingSignIn(handle: string, password: string) {
    await click("Continue with an existing AT Protocol account");
    await page.getByLabel("Handle", { exact: true }).fill(handle);
    assert.equal(await page.locator('input[type="password"]').count(), 0);
    await click("Continue with handle");
    await providerConsent(handle, password);
  }
  async function authorizeGroup(handle: string, password: string) {
    await page.getByRole("heading", { name: "Confirm with your provider" }).waitFor();
    await click("Continue to provider");
    await providerConsent(handle, password);
  }
  async function connect(identifier: string, password: string) {
    await page.goto(String((await tool("sign_in")).url));
    if (identifier.includes("@")) {
      await page.getByLabel("Email").fill(identifier);
      await page.getByLabel("Password").fill(password);
      await click("Sign in");
    } else await existingSignIn(identifier, password);
    await click("Approve connection");
    await page.getByText("Connection approved").waitFor();
  }
  async function publish(handle?: string) {
    await click("Publish");
    const review = page.getByRole("dialog");
    await review.getByText("Private Database — " + database, { exact: true }).waitFor();
    await review.getByText("Published by " + name, { exact: false }).waitFor();
    await review.getByRole("button", { name: "Publish" }).click();
    if (handle) await authorizeGroup(handle, "test");
    await click("Copy link");
    await page.getByRole("button", { name: "Copied" }).waitFor();
    return page.evaluate(() => navigator.clipboard.readText());
  }
  async function add(value: string) {
    await click("Add record");
    const draft = page.getByLabel("Record name");
    await draft.fill(value);
    await draft.press("Enter");
    await page.getByRole("cell", { name: value, exact: true }).waitFor();
  }
  async function read(tab: Page, link: string, title: string, rows: string[]) {
    await tab.goto(link);
    await tab.getByRole("heading", { name: title, exact: true }).waitFor();
    await tab.getByText("Published by " + name, { exact: true }).waitFor();
    await tab.getByRole("columnheader", { name: "Name" }).waitFor();
    assert.deepEqual(await tab.getByRole("cell").allTextContents(), rows);
    assert.equal(await tab.locator("button, input, textarea, nav, [contenteditable]").count(), 0);
    assert.ok(!(await tab.locator("body").innerText()).includes(database));
  }
  await connect("matt.test", "test");
  assert.deepEqual((await tool("list_system_invitations")).invitations, []);
  await page.goto(home);
  await existingSignIn("bryan.test", "test");
  await page.getByRole("heading", { name: "You haven’t joined Cells yet" }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Sign in", exact: true }).count(), 0);
  await click("Cancel");
  await tool("create_system_invitation", { email });
  const bryanEmail = "bryan-" + randomUUID() + "@example.test";
  await tool("create_system_invitation", { email: bryanEmail });
  await tool("sign_out");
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
  const path = { organizationId, databaseId };
  await create("Table", "Hills");
  await add("Pine Ridge");
  const bookmark = page.url();
  const hills = { ...path, tableId: new URL(bookmark).pathname.split("/")[6]! };
  const link = await publish();
  assert.ok(link.startsWith(home + "/") && link.endsWith("/views/hills"));
  const nina = await browser.newPage();
  await read(nina, link, "Hills", ["Pine Ridge"]);
  const clara = await context.newPage();
  await read(clara, link, "Hills", ["Pine Ridge"]);
  await clara.close();
  await create("Table", "Bus stops");
  const stopsLink = await publish();
  assert.notEqual(stopsLink, link);
  await read(nina, stopsLink, "Bus stops", []);
  await add("Library");
  await page.reload();
  await page.getByText("Published", { exact: true }).waitFor();
  await read(nina, stopsLink, "Bus stops", ["Library"]);
  const stops = { ...path, tableId: new URL(page.url()).pathname.split("/")[6]! };
  await page.getByRole("link", { name: "Hills" }).click();
  await page.getByRole("cell", { name: "Pine Ridge" }).dblclick();
  await page.getByLabel("Record name").fill("Pine Summit");
  await page.getByLabel("Record name").press("Enter");
  await page.getByRole("cell", { name: "Pine Summit" }).waitFor();
  await page.reload();
  await page.getByText("Published", { exact: true }).waitFor();
  await read(nina, link, "Hills", ["Pine Summit"]);
  await page.goto(home);
  await click("Sign out");
  await page.getByLabel("Email").waitFor();
  await client.close();

  const project = process.env.CELLS_TEST_PROJECT;
  if (project) {
    assert.match(project, /^cells-009-test-[0-9a-f-]+$/);
    const compose = ["compose", "-p", project, "-f", "compose.yaml"];
    await run("docker", [...compose, "down"]);
    await run("docker", [...compose, "up", "--wait", "--wait-timeout", "90"]);
  }
  const { did, accessJwt } = await login(email, password);
  const grantFile = root + "/join.sqlite.organizations/" + organizationId + ".json";
  const grant = await loadConfig(grantFile);
  const discovered = await independent(grant.repo, grant.space, did, accessJwt);
  const tables = [{ id: hills.tableId, name: "Hills" }, { id: stops.tableId, name: "Bus stops" }];
  assert.deepEqual(discovered, {
    organization: { id: organizationId, name },
    databases: [{ id: databaseId, name: database, accountId: account.id, did, tables }],
  });

  client = await start(true);
  await read(nina, link, "Hills", ["Pine Summit"]);
  const published = await tool("read_public_view", { path: new URL(link).pathname });
  const otherView = await tool("read_public_view", { path: new URL(stopsLink).pathname });
  assert.notEqual(published.collection, otherView.collection);
  assert.notEqual(published.uri, otherView.uri);
  assert.deepEqual((published.rows as { name: string }[]).map(row => row.name), ["Pine Summit"]);
  await tool("open_table", hills, true);
  await page.goto(home);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await click("Sign in");
  await page.getByRole("link", { name: database }).click();
  await page.getByRole("link", { name: "Hills" }).waitFor();
  assert.equal(page.url(), url);
  const opened = await context.newPage();
  await opened.goto(bookmark);
  await opened.getByRole("cell", { name: "Pine Summit" }).waitFor();
  const draft = await context.newPage();
  await draft.goto(home);
  await draft.getByRole("button", { name: "Create Organization" }).click();
  await draft.getByLabel("Name", { exact: true }).fill("Clara’s unfinished form");

  await connect(email, password);
  assert.deepEqual(await tool("list_tables", path), { type: "ListTables", databaseName: database, tables });
  assert.equal((await tool("get_publication_status", hills)).url, link);
  assert.match(JSON.stringify(await tool("open_table", hills)), /Pine Summit/);
  await page.goto(await invitation(bryanEmail));
  await existingSignIn("bryan.test", "test");
  await click("Join Cells");
  await page.getByText("No Organizations yet").waitFor();
  const bryanAccount = (await (await page.request.get(home + "/api/account")).json()).account;
  await click("Sign out");
  await existingSignIn("bryan.test", "test");
  await click("Sign in");
  await page.getByText("No Organizations yet").waitFor();
  assert.deepEqual((await (await page.request.get(home + "/api/account")).json()).account, bryanAccount);
  await draft.getByRole("dialog").waitFor({ state: "detached", timeout: 3000 });
  assert.ok(!(await draft.locator("body").innerText()).includes(email));
  assert.ok(!(await draft.locator("body").innerText()).includes(name));
  await page.reload();
  await page.getByText("No Organizations yet").waitFor();
  await page.goto(url);
  await page.getByText("Database unavailable").waitFor();
  await page.goto(bookmark);
  await page.getByText("Table unavailable").waitFor();
  await page.goto(home);
  await create("Organization", name);
  await authorizeGroup("bryan.test", "test");
  await page.getByText("No Databases yet").waitFor();
  const bryanId = new URL(page.url()).pathname.split("/")[2]!;
  assert.notEqual(bryanId, organizationId);
  assert.equal(await page.locator("nav a").count(), 1);
  await opened.getByRole("cell", { name: "Pine Summit" }).waitFor({ state: "detached", timeout: 3000 });
  assert.ok(!(await opened.locator("body").innerText()).includes(database));
  await create("Database", database);
  await page.getByRole("link", { name: database }).click();
  await create("Table", "Hills");
  await add("Bryan’s lookout");
  const otherLink = await publish("bryan.test");
  assert.equal(otherLink, link.replace("/views/", "2/views/"));
  await read(nina, otherLink, "Hills", ["Bryan’s lookout"]);
  await read(nina, link, "Hills", ["Pine Summit"]);
  await tool("list_databases", { organizationId: bryanId }, true);
  assert.deepEqual((await tool("list_organizations")).organizations, [{ id: organizationId, name }]);
  assert.equal((await tool("list_tables", path)).databaseName, database);

  await tool("sign_out");
  await connect("bryan.test", "test");
  await tool("open_table", hills, true);
  await tool("add_record", { ...hills, id: randomUUID(), name: "Unauthorized" }, true);

  await tool("sign_out");
  await connect(email, password);
  assert.doesNotMatch(JSON.stringify(await tool("open_table", hills)), /Unauthorized/);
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
