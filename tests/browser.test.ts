import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";
import type { Route } from "playwright";
import type { Command } from "@cells/application";
import { editorFor, nameCellsFor, openBrowser, screenshot, tablePath } from "./support/browser.js";
import { openMcpClient } from "./support/mcp.js";

async function session(t: TestContext, viewport?: { width: number; height: number }) {
  const app = await openBrowser(viewport);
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
  await screenshot(page, "desktop-initial-empty-home");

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
  await draft.fill("Taylor");
  await draft.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  assert.equal(await draft.inputValue(), "Taylor");
  assert.ok(await draft.isEditable());
  assert.deepEqual(await nameCellsFor(page).allInnerTexts(), ["Sam"]);

  const chosen = page.getByRole("cell", { name: "Sam", exact: true });
  await chosen.click();
  await page.getByRole("cell", { name: "Taylor", exact: true }).waitFor();
  assert.ok(await chosen.evaluate((cell) => cell === document.activeElement));
});
