import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createConnection } from "node:net";
import { test, type TestContext } from "node:test";
import type { Route } from "playwright";
import type { Command } from "@cells/application";
import { editorFor, nameCellsFor, openBrowser, screenshot, tablePath } from "./support/browser.js";
import { createHttpServer } from "../packages/local/src/http-server.js";
import { publicRepoFixture, roomsPath, type PublicRepoFixture } from "./support/public-repo.js";
import { openMcpClient } from "./support/mcp.js";

async function session(t: TestContext, viewport?: { width: number; height: number }, repo?: PublicRepoFixture) {
  const app = await openBrowser(viewport, repo);
  t.after(() => app.driver.close());
  return app;
}

async function createRoster(app: Awaited<ReturnType<typeof session>>) {
  const { driver } = app;
  const organizationId = await driver.createOrganization("Wildflower");
  const databaseId = await driver.createDatabase({ organizationId }, "Wildflower Ski Days");
  const tableId = await driver.createTable({ organizationId, databaseId }, "Kids");
  return { organizationId, databaseId, tableId };
}

async function loseCommittedReply(route: Route, origin: string | undefined, hold?: Promise<void>) {
  assert.ok(origin);
  const response = await route.fetch({ headers: { ...route.request().headers(), origin } });
  assert.ok(response.ok(), `The underlying write returned ${response.status()}`);
  await hold;
  await route.fulfill({ status: 503, json: { error: "Request failed" } });
}

test("draft saves once and retains its identity on retry", async (t) => {
  const app = await session(t);
  await createRoster(app);
  const { page } = app;
  const add = page.getByRole("button", { name: "Add record", exact: true });
  const draft = editorFor(page);
  const nameCells = nameCellsFor(page);
  await screenshot(page, "desktop-empty-table");

  await add.click();
  assert.ok(await draft.evaluate((input) => input === document.activeElement));
  await draft.fill("Cancelled");
  await draft.press("Escape");
  await draft.waitFor({ state: "hidden" });
  await page.waitForFunction(() => document.activeElement?.textContent?.includes("Add record"));
  assert.equal(await nameCells.count(), 0);

  const attempts: Command[] = [];
  const release = Promise.withResolvers<void>();
  await page.route("**/api/execute", async (route) => {
    attempts.push(route.request().postDataJSON());
    if (attempts.length === 1) {
      await loseCommittedReply(route, app.origin, release.promise);
    } else {
      await route.continue();
    }
  });

  await add.click();
  await draft.fill("Sam");
  await screenshot(page, "desktop-editing-draft");
  await draft.press("Enter");
  try {
    await page.getByText("Saving…", { exact: true }).waitFor();
    assert.equal(await draft.inputValue(), "Sam");
    assert.equal(await nameCells.count(), 0);
    assert.ok(await page.getByText("0 records", { exact: true }).isVisible());
    await draft.press("Enter");
    await page.getByRole("columnheader", { name: "Name" }).click();
  } finally {
    release.resolve();
  }

  const retryButton = page.getByRole("button", { name: "Retry save" });
  await retryButton.waitFor();
  assert.equal(await draft.inputValue(), "Sam");
  await screenshot(page, "desktop-failed-draft");
  await retryButton.click();
  await draft.waitFor({ state: "hidden" });
  assert.equal(attempts.length, 2);
  const [original, retry] = attempts;
  assert.ok(original && retry);
  assert.equal(retry.id, original.id);
  assert.deepEqual(retry, original);
  assert.equal(await nameCells.count(), 1);
  assert.equal(await nameCells.first().innerText(), "Sam");
  assert.ok(await page.getByText("1 record", { exact: true }).isVisible());
  await nameCells.first().click();
  await screenshot(page, "desktop-populated-grid");

  await add.click();
  await draft.fill("Taylor");
  await page.getByRole("columnheader", { name: "Name" }).click();
  await draft.waitFor({ state: "hidden" });
  assert.deepEqual(await nameCells.allInnerTexts(), ["Sam", "Taylor"]);
  assert.equal(attempts.length, 3);
});

test("private link unavailable", async (t) => {
  const app = await session(t);
  const path = await createRoster(app);
  await app.driver.addRecord(path, "Sam");
  const address = new URL(app.page.url()).pathname;
  await app.driver.useAccount("matt");
  await app.go(address);
  const page = app.page;
  await page.getByText("Table unavailable").waitFor();
  assert.equal(await page.getByText("Table unavailable").count(), 1);
  await screenshot(page, "desktop-table-unavailable");
  const denied = await page.locator("main").innerText();
  for (const privateName of ["Wildflower", "Wildflower Ski Days", "Kids", "Sam"]) {
    assert.equal(await page.getByText(privateName, { exact: true }).count(), 0);
  }
  assert.equal(await page.getByRole("table").count(), 0);
  await app.go(tablePath({ ...path, tableId: randomUUID() }));
  await page.getByText("Table unavailable").waitFor();
  assert.equal(await page.locator("main").innerText(), denied);
  await page.getByRole("link", { name: "Back to home" }).click();
  await page.getByText("No Organizations yet").waitFor();
});

test("browser to MCP restart", async (t) => {
  const app = await session(t);
  const path = await createRoster(app);
  const recordId = await app.driver.addRecord(path, "Sam");
  const savedTable = await app.driver.openTable(path);
  assert.equal(savedTable.type, "OpenTable");
  const field = savedTable.fields[0];
  assert.ok(field);
  assert.deepEqual(savedTable.records, [{ id: recordId, values: { [field.id]: "Sam" } }]);
  await app.stopHost();
  const mcp = await openMcpClient(app.file, "colleen");
  try {
    const reply = await mcp.callTool({ name: "open_table", arguments: path });
    assert.notEqual(reply.isError, true);
    const mcpTable = reply.structuredContent;
    assert.deepEqual(mcpTable, savedTable);
  } finally {
    await mcp.close();
  }
});

test("creation dialogs retry the original name and ID once", async (t) => {
  const app = await session(t);
  const { page } = app;
  await app.go("/");
  await page.getByText("No Organizations yet").waitFor();

  const attempts: Command[] = [];
  const failed = new Set<string>();
  await page.route("**/api/execute", async (route) => {
    const command: Command = route.request().postDataJSON();
    attempts.push(command);
    if (failed.has(command.type)) {
      await route.continue();
    } else {
      failed.add(command.type);
      await loseCommittedReply(route, app.origin);
    }
  });

  for (const [entity, name] of [["Organization", "Wildflower"], ["Database", "Wildflower Ski Days"], ["Table", "Kids"]] as const) {
    await page.getByRole("button", { name: `Create ${entity}`, exact: true }).click();
    const dialog = page.getByRole("dialog", { name: `Create ${entity}`, exact: true });
    const input = dialog.getByRole("textbox", { name: "Name", exact: true });
    await input.fill(name);
    await input.press("Enter");
    await input.press("Enter");
    const retry = dialog.getByRole("button", { name: "Retry" });
    await retry.waitFor();
    assert.equal(await input.inputValue(), name);
    await retry.click();
    await dialog.waitFor({ state: "hidden" });
    assert.deepEqual(attempts.at(-1), attempts.at(-2));
    await page.getByRole("link", { name, exact: true }).waitFor();
    assert.equal(await page.getByRole("link", { name, exact: true }).count(), 1);
    if (entity === "Database") {
      await screenshot(page, "desktop-home-with-data");
      await page.getByRole("link", { name, exact: true }).click();
    }
  }
  assert.equal(attempts.length, 6);
});

test("HTTP only accepts same-origin validated commands for the host Account", async (t) => {
  const app = await session(t);
  const { origin } = app;
  assert.ok(origin);
  const valid = { type: "CreateOrganization", id: randomUUID(), name: "Wildflower" };
  async function send(path: string, payload: object, requestOrigin?: string) {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (requestOrigin) headers.Origin = requestOrigin;
    return fetch(origin + path, { method: "POST", headers, body: JSON.stringify(payload) });
  }
  assert.equal((await send("/api/execute", valid, "https://example.com")).status, 403);
  assert.equal((await send("/api/execute", valid)).status, 403);
  assert.equal((await send("/api/execute", { ...valid, accountId: "matt" }, origin)).status, 400);
  assert.equal((await send("/api/query", { type: "ListOrganizations", accountId: "matt" }, origin)).status, 400);
  assert.equal((await fetch(origin + "/cells.sqlite")).status, 404);
  assert.deepEqual(await app.driver.listOrganizations(), []);
});

test("navigation clears a private grid while the next Table loads", async (t) => {
  const app = await session(t);
  const path = await createRoster(app);
  await app.driver.addRecord(path, "Sam");
  const tableId = await app.driver.createTable(path, "Seasons");
  await app.driver.openTable(path);
  const { page } = app;
  assert.ok(await page.getByRole("cell", { name: "Sam" }).isVisible());
  const release = Promise.withResolvers<void>();
  await page.route("**/api/query", async (route) => {
    const query = route.request().postDataJSON();
    if (query.type === "OpenTable" && query.tableId === tableId) {
      await release.promise;
    }
    await route.continue();
  });
  await page.getByRole("link", { name: "Seasons", exact: true }).click();
  try {
    await page.getByText("Loading Table…", { exact: true }).waitFor();
    assert.equal(await page.getByText("Sam", { exact: true }).count(), 0);
    assert.equal(await page.getByText("Kids", { exact: true }).count(), 0);
  } finally {
    release.resolve();
  }
  await page.getByRole("link", { name: "Seasons", exact: true }).and(page.locator('[aria-current="page"]')).waitFor();
  assert.equal(await nameCellsFor(page).count(), 0);
});

test("narrow screens keep home and the grid usable", async (t) => {
  const app = await session(t, { width: 390, height: 844 });
  const { page } = app;
  await app.go("/");
  await page.getByText("No Organizations yet").waitFor();
  await screenshot(page, "narrow-initial-empty-home");
  const path = await createRoster(app);
  await screenshot(page, "narrow-empty-table");
  const draft = editorFor(page);
  await page.route("**/api/execute", (route) => route.fulfill({ status: 503, json: { error: "Request failed" } }), { times: 1 });
  await page.getByRole("button", { name: "Add record", exact: true }).click();
  await draft.fill("Sam");
  await draft.press("Enter");
  const retry = page.getByRole("button", { name: "Retry save" });
  await retry.waitFor();
  assert.equal(await draft.inputValue(), "Sam");
  await screenshot(page, "narrow-failed-draft");
  await retry.click();
  await draft.waitFor({ state: "hidden" });
  const nameCells = nameCellsFor(page);
  assert.equal(await nameCells.count(), 1);
  await nameCells.first().click();
  await screenshot(page, "narrow-populated-grid");
  await app.driver.listDatabases(path);
  await screenshot(page, "narrow-home-with-data");
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
});

test("the empty home shows a full-size Organization icon", async (t) => {
  const app = await session(t);
  const { page } = app;
  await app.go("/");
  await page.getByRole("heading", { name: "No Organizations yet" }).waitFor();
  const icon = await page.locator(".home-empty .organization-icon").boundingBox();
  assert.ok(icon && icon.width >= 24 && icon.height >= 24, JSON.stringify(icon));
});

test("the empty home renders both locally served DM Sans weights", async (t) => {
  const app = await session(t);
  const { page } = app;
  const fontResponses: { sameOrigin: boolean; status: number; type: string | undefined }[] = [];
  page.on("response", (response) => {
    if (response.request().resourceType() === "font") {
      fontResponses.push({
        sameOrigin: new URL(response.url()).origin === app.origin,
        status: response.status(),
        type: response.headers()["content-type"],
      });
    }
  });
  await app.go("/");
  await page.getByRole("heading", { name: "No Organizations yet" }).waitFor();
  await page.evaluate(async () => { await document.fonts.ready; });

  const cdp = await page.context().newCDPSession(page);
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");
  const { root } = await cdp.send("DOM.getDocument");
  const renderedFonts = [];
  for (const [selector, sample] of [[".home-empty p", "description"], [".home-empty h1", "heading"]] as const) {
    const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector });
    const { fonts } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId });
    const usedFonts = fonts.filter(({ glyphCount }) => glyphCount > 0);
    t.diagnostic(`Empty home ${sample} rendered fonts: ${JSON.stringify(usedFonts)}`);
    renderedFonts.push(usedFonts.map(({ postScriptName, isCustomFont }) => ({ postScriptName, isCustomFont })));
  }
  t.diagnostic(`Empty home font responses: ${JSON.stringify(fontResponses)}`);
  await screenshot(page, "desktop-initial-empty-home");

  assert.deepEqual(renderedFonts, [
    [{ postScriptName: "DMSans-Regular", isCustomFont: true }],
    [{ postScriptName: "DMSans-Bold", isCustomFont: true }],
  ]);
  assert.deepEqual(fontResponses, Array.from({ length: 2 }, () => ({
    sameOrigin: true,
    status: 200,
    type: "font/woff",
  })));
});

test("a narrow Table strip scrolls and reveals each newly selected Table", async (t) => {
  const app = await session(t, { width: 390, height: 844 });
  const kids = await createRoster(app);
  const { page } = app;
  const strip = page.getByRole("navigation", { name: "Tables", exact: true });
  const links = strip.locator(".table-links");
  const create = strip.getByRole("button", { name: "Create Table", exact: true });
  const activeTab = strip.locator('a[aria-current="page"]');
  const initialHeight = (await strip.boundingBox())?.height;

  async function addTable(name: string) {
    await create.click();
    const dialog = page.getByRole("dialog", { name: "Create Table", exact: true });
    await dialog.getByRole("textbox", { name: "Name", exact: true }).fill(name);
    await dialog.getByRole("button", { name: "Create", exact: true }).click();
    await activeTab.and(strip.getByRole("link", { name, exact: true })).waitFor();
  }

  async function checkActiveTab() {
    const tab = await activeTab.boundingBox();
    const scrollport = await links.boundingBox();
    assert.ok(tab && scrollport);
    assert.ok(tab.x >= scrollport.x && tab.x + tab.width <= scrollport.x + scrollport.width + 1,
      JSON.stringify({ tab, scrollport }));
    const button = await create.boundingBox();
    assert.ok(button && button.x >= 0 && button.x + button.width <= 390, JSON.stringify(button));
    assert.equal((await strip.boundingBox())?.height, initialHeight);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  }

  for (const name of ["Seasons", "Instructors", "Lift passes"]) await addTable(name);
  await screenshot(page, "narrow-multi-table");
  assert.equal(await strip.getByRole("link").count(), 4);
  const overflow = await links.evaluate((element) => element.scrollWidth - element.clientWidth);
  assert.ok(overflow > 0, `Expected the Table links to overflow horizontally, got ${overflow}px`);
  assert.ok(await links.evaluate((element) => element.scrollLeft > 0));
  await checkActiveTab();

  const longName = "Equipment fittings and rental reservations for the winter season";
  await addTable(longName);
  await screenshot(page, "narrow-long-table-label");
  await checkActiveTab();
  const label = activeTab.getByText(longName, { exact: true });
  assert.ok(await label.evaluate((element) => element.scrollWidth > element.clientWidth
    && getComputedStyle(element).textOverflow === "ellipsis"));

  await page.goBack();
  await activeTab.and(strip.getByRole("link", { name: "Lift passes", exact: true })).waitFor();
  await checkActiveTab();
  await app.go(tablePath(kids));
  await activeTab.and(strip.getByRole("link", { name: "Kids", exact: true })).waitFor();
  await checkActiveTab();
});

test("access denial clears an already open private Table", async (t) => {
  const app = await session(t);
  const path = await createRoster(app);
  await app.driver.addRecord(path, "Sam");
  const { page } = app;
  await app.changeHostAccount("matt");

  await page.getByRole("button", { name: "Add record", exact: true }).click();
  const draft = editorFor(page);
  await draft.fill("Taylor");
  await draft.press("Enter");
  const unavailable = page.getByRole("heading", { name: "Table unavailable" });
  await unavailable.waitFor();
  assert.equal(await page.getByRole("table").count(), 0);
  for (const privateName of ["Wildflower Ski Days", "Kids", "Sam", "Taylor"]) {
    assert.equal(await page.getByText(privateName, { exact: true }).count(), 0);
  }
});

test("dismissing a failed record draft shows a write that already committed", async (t) => {
  const app = await session(t);
  await createRoster(app);
  const { page } = app;
  await page.route("**/api/execute", (route) => loseCommittedReply(route, app.origin), { times: 1 });

  await page.getByRole("button", { name: "Add record", exact: true }).click();
  const draft = editorFor(page);
  await draft.fill("Sam");
  await draft.press("Enter");
  await page.getByRole("button", { name: "Retry save" }).waitFor();
  await draft.press("Escape");
  await draft.waitFor({ state: "hidden" });
  assert.deepEqual(await nameCellsFor(page).allInnerTexts(), ["Sam"]);
  assert.ok(await page.getByText("1 record", { exact: true }).isVisible());
});

test("dismissing a failed creation dialog refreshes the committed list", async (t) => {
  const app = await session(t);
  const { page } = app;
  await app.go("/");
  await page.route("**/api/execute", (route) => loseCommittedReply(route, app.origin), { times: 1 });

  await page.getByRole("button", { name: "Create Organization", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Create Organization" });
  await dialog.getByRole("textbox", { name: "Name" }).fill("Wildflower");
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await dialog.getByRole("button", { name: "Retry", exact: true }).waitFor();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("link", { name: "Wildflower", exact: true }).waitFor();
  assert.equal(await page.getByRole("link", { name: "Wildflower", exact: true }).count(), 1);
});

test("refreshing an acknowledged record does not submit it again", async (t) => {
  const app = await session(t);
  await createRoster(app);
  const { page } = app;
  let writes = 0;
  await page.route("**/api/execute", (route) => {
    writes++;
    return route.continue();
  });
  await page.route("**/api/query", (route) => route.fulfill({ status: 503, json: { error: "Request failed" } }), { times: 1 });
  await page.getByRole("button", { name: "Add record", exact: true }).click();
  const draft = editorFor(page);
  await draft.fill("Sam");
  await draft.press("Enter");
  await page.getByRole("alert").getByText("Record saved. Couldn’t refresh the Table.").waitFor();
  assert.equal(await draft.inputValue(), "Sam");
  await page.getByRole("button", { name: "Retry refresh" }).click();
  await draft.waitFor({ state: "hidden" });
  assert.deepEqual(await nameCellsFor(page).allInnerTexts(), ["Sam"]);
  assert.equal(writes, 1);
});

test("a Table link waits for the draft save and leaves failures visible", async (t) => {
  const app = await session(t);
  const kids = await createRoster(app);
  const tableId = await app.driver.createTable(kids, "Seasons");
  await app.driver.openTable(kids);
  const { page } = app;
  const release = Promise.withResolvers<void>();
  await page.route("**/api/execute", async (route) => {
    await release.promise;
    await route.fulfill({ status: 503, json: { error: "Request failed" } });
  }, { times: 1 });
  const draft = editorFor(page);
  const seasons = page.getByRole("link", { name: "Seasons", exact: true });
  await page.getByRole("button", { name: "Add record", exact: true }).click();
  await draft.fill("Sam");
  try {
    await seasons.click();
    await page.getByText("Saving…", { exact: true }).waitFor();
    assert.equal(new URL(page.url()).pathname, tablePath(kids));
  } finally {
    release.resolve();
  }
  await page.getByRole("button", { name: "Retry save" }).waitFor();
  assert.equal(await draft.inputValue(), "Sam");
  await page.getByRole("button", { name: "Retry save" }).click();
  await page.getByRole("cell", { name: "Sam" }).waitFor();

  await page.getByRole("button", { name: "Add record", exact: true }).click();
  await draft.fill("Taylor");
  await seasons.click();
  await page.waitForURL("**" + tablePath({ ...kids, tableId }));
  await page.getByRole("link", { name: "Kids", exact: true }).click();
  await page.getByRole("cell", { name: "Taylor" }).waitFor();
});

test("composition Enter keeps the draft and blur keeps the chosen cell focused", async (t) => {
  const app = await session(t);
  const path = await createRoster(app);
  await app.driver.addRecord(path, "Sam");
  const { page } = app;
  await page.getByRole("button", { name: "Add record", exact: true }).click();
  const draft = editorFor(page);
  await page.locator('input[aria-label="Record name"]:focus').waitFor();
  await draft.fill("Taylor");
  await draft.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  assert.equal(await draft.inputValue(), "Taylor");
  assert.ok(await draft.isEditable());
  assert.ok(await draft.evaluate((input) => input === document.activeElement));
  assert.deepEqual(await nameCellsFor(page).allInnerTexts(), ["Sam"]);

  const chosen = page.getByRole("cell", { name: "Sam", exact: true });
  await chosen.click();
  await page.getByRole("cell", { name: "Taylor", exact: true }).waitFor();
  // A focus restore queued by the save must have had a chance to run.
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  assert.ok(await chosen.evaluate((cell) => cell === document.activeElement));
});

test("denied Table creation clears the open private grid", async (t) => {
  const app = await session(t);
  const path = await createRoster(app);
  await app.driver.addRecord(path, "Sam");
  const { page } = app;
  assert.ok(await page.getByRole("cell", { name: "Sam" }).isVisible());
  await app.changeHostAccount("matt");

  await page.getByRole("button", { name: "Create Table", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Create Table", exact: true });
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill("Seasons");
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("heading", { name: "Table unavailable", exact: true }).waitFor();
  assert.equal(await dialog.count(), 0);
  assert.equal(await page.getByRole("table").count(), 0);
  for (const label of ["Wildflower Ski Days", "Kids", "Sam"]) {
    assert.equal(await page.getByText(label, { exact: true }).count(), 0);
  }
});

test("denied Database creation clears the open private Organization", async (t) => {
  const app = await session(t);
  const path = await createRoster(app);
  await app.driver.listDatabases(path);
  const { page } = app;
  assert.ok(await page.getByRole("link", { name: "Wildflower Ski Days" }).isVisible());
  await app.changeHostAccount("matt");

  await page.getByRole("button", { name: "Create Database", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Create Database", exact: true });
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill("Summer");
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("heading", { name: "Organization unavailable", exact: true }).waitFor();
  assert.equal(await dialog.count(), 0);
  for (const label of ["Wildflower", "Wildflower Ski Days"]) {
    assert.equal(await page.getByText(label, { exact: true }).count(), 0);
  }
});

test("the HTTP host shuts down with an unused socket", async (t) => {
  const app = await session(t);
  assert.ok(app.origin);
  const origin = new URL(app.origin);
  const socket = createConnection({ host: origin.hostname, port: Number(origin.port) });
  t.after(() => { socket.destroy(); });
  await once(socket, "connect", { signal: AbortSignal.timeout(3_000) });
  const disconnected = once(socket, "close", { signal: AbortSignal.timeout(5_000) });
  await Promise.all([app.stopHost(), disconnected]);
});

test("HTTP logs unexpected errors without disclosing private values", async (t) => {
  const secret = "fictional-private-kid-name";
  const server = createHttpServer({
    async publishView() { assert.fail("No publication expected"); },
    async execute() {
      throw new Error(secret, { cause: Object.assign(new Error(secret), { code: "SQLITE_BUSY" }) });
    },
    async query() {
      throw Object.assign(new TypeError(secret), { code: secret });
    },
  }, { index: Buffer.alloc(0), assets: new Map() });
  server.listen(0, "127.0.0.1");
  await once(server, "listening", { signal: AbortSignal.timeout(3_000) });
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const origin = `http://127.0.0.1:${address.port}`;
  const stderr: string[] = [];
  const write = t.mock.method(process.stderr, "write", (chunk: string | Uint8Array) => {
    stderr.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString());
    return true;
  });
  try {
    for (const [path, payload] of [
      ["execute", { type: "CreateOrganization", id: randomUUID(), name: secret }],
      ["query", { type: "ListOrganizations" }],
    ] as const) {
      const response = await fetch(`${origin}/api/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: origin },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(3_000),
      });
      assert.equal(response.status, 500);
      assert.deepEqual(await response.json(), { error: "Request failed" });
    }
    assert.deepEqual(stderr.join("").trim().split("\n"), [
      "Cells HTTP execute failed (SQLITE_BUSY)",
      "Cells HTTP query failed (TypeError)",
    ]);
  } finally {
    write.mock.restore();
  }
});

for (const [size, width, height] of [["desktop", 1440, 900], ["narrow", 390, 844]] as const) {
  test(`${size} Rooms review, publication and automatic update`, async (t) => {
    const repo = await publicRepoFixture();
    const app = await session(t, { width, height }, repo);
    t.after(() => repo.close());
    const { driver } = app;
    await driver.useAccount("matt");
    const { organizationId, databaseId } = roomsPath;
    assert.equal(await driver.createDatabase({ organizationId }, "606 Arts Space"), databaseId);
    assert.equal(await driver.createTable({ organizationId, databaseId }, "Rooms"), roomsPath.tableId);
    for (const name of ["Metal studio", "Wood studio", "Gallery"]) await driver.addRecord(roomsPath, name);
    const { page } = app;

    if (size === "desktop") {
      await app.stopHost();
      const client = await openMcpClient(app.file, "matt", { repo });
      try {
        const result = await client.callTool({ name: "publish_view", arguments: roomsPath });
        assert.deepEqual(result.structuredContent, {
          type: "UseCells", message: "Open NCLT → 606 Arts Space → Rooms in Cells and choose Publish.",
        });
        assert.equal(repo.controls.writeRequests, 0);
      } finally {
        await client.close();
      }
      await driver.restart();
    }

    await driver.openTable(roomsPath);
    await app.page.getByText("Private", { exact: true }).waitFor();
    const preview = await driver.previewPublication(roomsPath);
    assert.equal(preview.type, "PreviewPublication");
    assert.equal(preview.recordCount, 3);
    const active = app.page;
    const review = active.getByRole("dialog", { name: "Publish the Rooms Default View?" });
    await screenshot(active, `${size}-publication-summary`);
    const attempts: unknown[] = [];
    await active.route("**/api/execute", async (route) => {
      const command = route.request().postDataJSON();
      if (command.type !== "PublishView") return route.continue();
      attempts.push(command);
      if (attempts.length === 1) await loseCommittedReply(route, app.origin);
      else await route.continue();
    });
    // Keep the last private status until Matt explicitly retries the lost reply.
    const privateStatus = await driver.publicationStatus(roomsPath);
    const holdStatus = (route: Route) => route.request().postDataJSON().type === "GetPublicationStatus"
      ? route.fulfill({ json: privateStatus }) : route.continue();
    await active.route("**/api/query", holdStatus);
    try {
      await driver.publicationStatus(roomsPath);
      await review.getByRole("button", { name: "Publish", exact: true }).click();
      await review.getByRole("button", { name: "Retry", exact: true }).click();
      await review.waitFor({ state: "hidden" });
    } finally {
      await active.unroute("**/api/query", holdStatus);
    }
    assert.equal(attempts.length, 2);
    assert.deepEqual(attempts[0], attempts[1]);
    const status = active.getByRole("status", { name: "Publication status" });
    await status.getByText("Public", { exact: true }).waitFor();
    await status.getByText("Published", { exact: true }).waitFor();
    const gridLabel = active.getByText("Grid view", { exact: true });
    assert.equal(await gridLabel.evaluate((label) => {
      const text = document.createRange();
      text.selectNodeContents(label);
      return text.getClientRects().length;
    }), 1);
    await screenshot(active, `${size}-publication-published`);

    repo.controls.blocked = true;
    await driver.addRecord(roomsPath, "Pottery studio");
    await status.getByText("Update pending", { exact: true }).waitFor();
    await status.getByText("Cells will retry automatically.", { exact: true }).waitFor();
    await active.getByRole("cell", { name: "Pottery studio" }).waitFor();
    await screenshot(active, `${size}-publication-update-pending`);
    repo.controls.blocked = false;
    await status.getByText("Published", { exact: true }).waitFor();

    if (size === "desktop") {
      const refuseStatus = async (route: Route) => {
        if (route.request().postDataJSON().type !== "GetPublicationStatus") return route.continue();
        await route.fulfill({ status: 503, json: { error: "Request failed" } });
      };
      await active.route("**/api/query", refuseStatus);
      await active.reload();
      await active.getByRole("heading", { name: "Couldn’t open Table" }).waitFor();
      assert.equal(await active.getByRole("button", { name: "Add record" }).count(), 0);
      await active.unroute("**/api/query", refuseStatus);

      const received = Promise.withResolvers<void>();
      const release = Promise.withResolvers<void>();
      await active.route("**/api/query", async (route) => {
        if (route.request().postDataJSON().type === "GetPublicationStatus") {
          received.resolve();
          await release.promise;
        }
        await route.continue();
      });
      await active.reload();
      try {
        await received.promise;
        assert.equal(await active.getByRole("button", { name: "Add record" }).count(), 0);
      } finally {
        release.resolve();
      }
      await status.getByText("Public", { exact: true }).waitFor();
      await active.getByRole("button", { name: "Add record" }).waitFor();

      await app.changeHostAccount("colleen");
      await active.getByRole("heading", { name: "Table unavailable" }).waitFor();
      for (const label of ["606 Arts Space", "Rooms", "Gallery", "Pottery studio", "Public"]) {
        assert.equal(await active.getByText(label, { exact: true }).count(), 0);
      }
    } else {
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    }
  });
}

async function roomsSession(t: TestContext) {
  const repo = await publicRepoFixture();
  t.after(() => repo.close());
  const app = await session(t, undefined, repo);
  await app.driver.useAccount("matt");
  const { organizationId, databaseId } = roomsPath;
  await app.driver.createDatabase({ organizationId }, "606 Arts Space");
  await app.driver.createTable({ organizationId, databaseId }, "Rooms");
  await app.driver.addRecord(roomsPath, "Gallery");
  return app;
}

test("Rooms review closes when another tab makes the View public", async (t) => {
  const { page, origin } = await roomsSession(t);
  assert.ok(origin);
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  const review = page.getByRole("dialog", { name: "Publish the Rooms Default View?" });
  await review.getByText(/Name of the one Room/).waitFor();

  const tab = await page.context().newPage();
  await tab.goto(origin + tablePath(roomsPath));
  await tab.getByRole("button", { name: "Publish", exact: true }).click();
  await tab.getByRole("dialog").getByRole("button", { name: "Publish", exact: true }).click();

  const status = page.getByRole("status", { name: "Publication status" });
  await status.getByText("Public", { exact: true }).waitFor();
  await review.waitFor({ state: "hidden", timeout: 3_000 });
});

for (const outcome of ["failed write", "changed preview"] as const) {
  test(`Rooms review recovers from two Escapes during a delayed ${outcome}`, async (t) => {
    const app = await roomsSession(t);
    const { page, origin } = app;
    assert.ok(origin);
    await page.getByRole("button", { name: "Publish", exact: true }).click();
    const review = page.getByRole("dialog", { name: "Publish the Rooms Default View?" });
    await review.getByText(/Name of the one Room/).waitFor();

    if (outcome === "changed preview") {
      const tab = await page.context().newPage();
      await tab.goto(origin + tablePath(roomsPath));
      await tab.getByRole("button", { name: "Add record", exact: true }).click();
      await editorFor(tab).fill("Pottery studio");
      await editorFor(tab).press("Enter");
      await tab.getByRole("cell", { name: "Pottery studio", exact: true }).waitFor();
      await tab.close();
      await page.bringToFront();
    }

    const request = page.waitForRequest((request) => request.url().endsWith("/api/execute")
      && request.postDataJSON().type === "PublishView", { timeout: 3_000 });
    const release = Promise.withResolvers<void>();
    await page.route("**/api/execute", async (route) => {
      await release.promise;
      if (outcome === "failed write") await route.fulfill({ status: 503, json: { error: "Unavailable" } });
      else await route.continue();
    }, { times: 1 });

    try {
      await review.getByRole("button", { name: "Publish", exact: true }).click();
      await request;
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");
    } finally {
      release.resolve();
    }

    const status = page.getByRole("status", { name: "Publication status" });
    if (outcome === "failed write") {
      await page.route("**/api/query", refusePublicationStatus);
      await review.getByRole("button", { name: "Retry", exact: true }).click({ timeout: 3_000 });
      await review.waitFor({ state: "hidden" });
      await status.getByText("Public", { exact: true }).waitFor({ timeout: 3_000 });
      await status.getByText("Couldn’t check publication status.", { exact: true }).waitFor({ timeout: 3_000 });
      assert.ok(await page.getByRole("button", { name: "Add record", exact: true }).isDisabled());
      await page.unroute("**/api/query", refusePublicationStatus);
    } else {
      await review.getByText(/Name of all 2 Rooms/).waitFor({ timeout: 3_000 });
      await review.getByRole("button", { name: "Publish", exact: true }).click();
    }
    await status.getByText("Published", { exact: true }).waitFor();
  });
}

async function refusePublicationStatus(route: Route) {
  if (route.request().postDataJSON().type !== "GetPublicationStatus") return route.continue();
  await route.fulfill({ status: 503, json: { error: "Unavailable" } });
}

for (const outage of [true, false]) {
  test(`Rooms draft needs an explicit save after ${outage ? "publication status fails" : "another tab publishes"}`, async (t) => {
    const app = await roomsSession(t);
    const { page, origin } = app;
    assert.ok(origin);
    const tab = await page.context().newPage();
    await tab.goto(origin + tablePath(roomsPath));
    await tab.getByText("Private", { exact: true }).waitFor();

    await page.bringToFront();
    const add = page.getByRole("button", { name: "Add record", exact: true });
    const unknown = page.getByText("Couldn’t check publication status.", { exact: true });
    if (outage) {
      await page.route("**/api/query", refusePublicationStatus);
      await unknown.waitFor({ timeout: 3_000 });
      assert.ok(await add.isDisabled());
      await page.unroute("**/api/query", refusePublicationStatus);
      await page.getByText("Private", { exact: true }).waitFor();
    }
    await add.click();
    const draft = editorFor(page);
    await draft.fill("Studio: North");
    let writes = 0;
    await page.route("**/api/execute", (route) => {
      if (route.request().postDataJSON().type === "AddRecord") writes++;
      return route.continue();
    });

    if (outage) {
      await page.route("**/api/query", refusePublicationStatus);
      await unknown.waitFor({ timeout: 3_000 });
      assert.equal(await page.getByText("Private", { exact: true }).count(), 0);
      assert.equal(await draft.getAttribute("readonly"), "");
      await draft.press("Enter");
      await page.getByRole("columnheader", { name: "Name" }).click();
      assert.equal(writes, 0);
      assert.equal(await draft.inputValue(), "Studio: North");
    }

    await tab.getByRole("button", { name: "Publish", exact: true }).click();
    const review = tab.getByRole("dialog", { name: "Publish the Rooms Default View?" });
    await review.getByRole("button", { name: "Publish", exact: true }).click();
    await tab.getByRole("status", { name: "Publication status" }).getByText("Published", { exact: true }).waitFor();
    if (outage) {
      assert.ok(await unknown.isVisible());
      await page.unroute("**/api/query", refusePublicationStatus);
    }

    const status = page.getByRole("status", { name: "Publication status" });
    await status.getByText("Published", { exact: true }).waitFor();
    await page.bringToFront();
    await draft.focus();
    await page.getByRole("columnheader", { name: "Name" }).click();
    assert.equal(await draft.inputValue({ timeout: 3_000 }), "Studio: North");
    assert.equal(writes, 0);
    await page.getByRole("button", { name: "Save record", exact: true }).click();
    await page.getByRole("cell", { name: "Studio: North", exact: true }).waitFor();
    assert.equal(writes, 1);

    if (outage) {
      await page.route("**/api/query", refusePublicationStatus);
      await unknown.waitFor({ timeout: 3_000 });
      assert.ok(await status.getByText("Public", { exact: true }).isVisible());
      assert.equal(await status.getByText("Published", { exact: true }).count(), 0);
      assert.ok(await add.isDisabled());
      await page.unroute("**/api/query", refusePublicationStatus);
      await status.getByText("Published", { exact: true }).waitFor();
      assert.ok(await add.isEnabled());
    }
  });
}
