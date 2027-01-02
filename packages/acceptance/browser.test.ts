import { fictionalOAuth } from "./support/identity-provider.js";
import { createJoinAccounts, createJoinSessions, listenJoinWeb } from "@cells/host";
import { openMemoryStore, openMemorySystemInvitationEmails } from "@cells/storage/memory";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createConnection } from "node:net";
import { test, type TestContext } from "node:test";
import type { Page, Route, ViewportSize } from "playwright";
import { createCells, createIdentity, Unavailable, type Command, type PublishView, type Query } from "@cells/application";
import { assertAbsent, beginDraft, button, createNamed, editorFor, nameCellsFor, openBrowser, screenshot, tablePath } from "./support/browser.js";
import { publicRepoFixture, roomsPath, type PublicRepoFixture } from "@cells/publishing/testing";
import { bryan, capture, claraDid, joinFixture } from "./support/join.js";
import { organizationFixture } from "./support/organization-fixture.js";
import { assistant } from "./support/assistant.js";
import { openMcpClient } from "./support/mcp.js";

async function session(t: TestContext, viewport?: ViewportSize, repo?: PublicRepoFixture) {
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

function failRequest(route: Route) {
  return route.fulfill({ status: 503, json: { error: "Request failed" } });
}

async function loseCommittedReply(route: Route, origin: string | undefined, hold?: Promise<void>) {
  assert.ok(origin);
  const response = await route.fetch({ headers: { ...route.request().headers(), origin } });
  assert.ok(response.ok(), `The underlying write returned ${response.status()}`);
  await hold;
  await failRequest(route);
}

async function editName(page: Page, previous: string, value: string) {
  await page.getByRole("cell", { name: previous, exact: true }).dblclick();
  const draft = editorFor(page);
  await draft.fill(value);
  return draft;
}

test("Add record saves a blank row even if typing is cancelled", async (t) => {
  const app = await session(t);
  const path = await createRoster(app);
  const { page } = app;
  await screenshot(page, "desktop-empty-table");
  const attempts: Command[] = [];
  await page.route("**/api/execute", (route) => {
    attempts.push(route.request().postDataJSON());
    return route.continue();
  });
  const draft = await beginDraft(page, "Cancelled");
  assert.ok(await draft.evaluate((input) => input === document.activeElement));
  await draft.press("Escape");
  await draft.waitFor({ state: "hidden" });
  const cell = nameCellsFor(page);
  assert.equal(await cell.count(), 1);
  assert.equal(await cell.textContent(), "");
  await page.reload();
  await nameCellsFor(page).waitFor();
  assert.deepEqual(await nameCellsFor(page).allTextContents(), [""]);
  assert.equal((await app.driver.openTable(path)).type, "OpenTable");
  assert.deepEqual(attempts.map(({ type }) => type), ["AddRecord"]);
});

test("Retry add opens the original blank row after a lost reply", async (t) => {
  const app = await session(t);
  await createRoster(app);
  const { page } = app;
  await page.route("**/api/execute", route => loseCommittedReply(route, app.origin), { times: 1 });
  await button(page, "Add record").click();
  const retry = button(page, "Retry add");
  await retry.waitFor();
  assert.ok(await retry.evaluate(element => element === document.activeElement));
  await page.keyboard.press("Enter");
  await editorFor(page).waitFor();
  assert.deepEqual(await nameCellsFor(page).allTextContents(), [""]);
});

test("Name Cell edits support replacement typing, Enter, Tab, Escape and Delete", async (t) => {
  const app = await session(t);
  const path = await createRoster(app);
  await app.driver.addRecord(path, "Sam");
  await app.driver.addRecord(path, "Taylor");
  const { page } = app;
  const cells = nameCellsFor(page);
  const draft = editorFor(page);
  const attempts: Command[] = [];
  await page.route("**/api/execute", (route) => {
    attempts.push(route.request().postDataJSON());
    return route.continue();
  });

  await cells.first().click();
  assert.equal(await draft.count(), 0);
  await page.keyboard.type("Sammy");
  assert.equal(await draft.inputValue({ timeout: 3_000 }), "Sammy");
  await draft.press("Enter");
  await cells.first().filter({ hasText: "Sammy" }).waitFor();
  await page.locator("tr[data-record-id] td:focus").and(cells.nth(1)).waitFor({ timeout: 3_000 });

  await cells.nth(1).dblclick();
  assert.equal(await draft.inputValue(), "Taylor");
  await draft.fill(" T. ");
  await draft.press("Tab");
  await draft.waitFor({ state: "hidden" });
  assert.deepEqual(await cells.allTextContents(), ["Sammy", " T. "]);

  await cells.nth(1).dblclick();
  await draft.fill("Cancelled");
  await draft.press("Escape");
  await draft.waitFor({ state: "hidden" });
  assert.equal(await cells.nth(1).textContent(), " T. ");
  await cells.nth(1).and(page.locator(":focus")).waitFor({ timeout: 3_000 });

  await cells.nth(1).dblclick();
  await page.getByRole("columnheader", { name: "Name" }).click();
  await draft.waitFor({ state: "hidden" });
  assert.equal(attempts.length, 2);

  await cells.nth(1).click();
  await page.keyboard.press("Delete");
  await draft.waitFor({ state: "hidden" });
  assert.deepEqual(await cells.allTextContents(), ["Sammy", ""]);
  assert.equal(attempts.length, 3);
});

test("edit saves once and retains its identity on retry", async (t) => {
  const app = await session(t);
  const path = await createRoster(app);
  await app.driver.addRecord(path, "Sam");
  const { page } = app;
  const draft = editorFor(page);
  const nameCells = nameCellsFor(page);
  await nameCells.first().dblclick();
  await draft.fill("Sammy");
  await screenshot(page, "desktop-editing-draft");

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

  await draft.press("Enter");
  try {
    await page.getByText("Saving…", { exact: true }).waitFor();
    assert.equal(await draft.inputValue(), "Sammy");
    assert.ok(await page.getByText("1 record", { exact: true }).isVisible());
    await draft.press("Enter");
    await page.getByRole("columnheader", { name: "Name" }).click();
  } finally {
    release.resolve();
  }

  const retryButton = button(page, "Retry save");
  await retryButton.waitFor();
  assert.equal(await draft.inputValue(), "Sammy");
  await screenshot(page, "desktop-failed-draft");
  await retryButton.click();
  await draft.waitFor({ state: "hidden" });
  assert.equal(attempts.length, 2);
  assert.ok(attempts[0]?.id);
  assert.deepEqual(attempts[1], attempts[0]);
  assert.deepEqual(await nameCells.allTextContents(), ["Sammy"]);
  await nameCells.first().click();
  await screenshot(page, "desktop-populated-grid");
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
  await assertAbsent(page, "Wildflower", "Wildflower Ski Days", "Kids", "Sam");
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
  const mcp = await openMcpClient(app.file, "clara");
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
    await button(page, `Create ${entity}`).click();
    const dialog = page.getByRole("dialog", { name: `Create ${entity}`, exact: true });
    const input = dialog.getByRole("textbox", { name: "Name", exact: true });
    await input.fill(name);
    await input.press("Enter");
    await input.press("Enter");
    const retry = button(dialog, "Retry");
    await retry.waitFor();
    assert.equal(await input.inputValue(), name);
    await retry.click();
    await dialog.waitFor({ state: "hidden" });
    assert.deepEqual(attempts.at(-1), attempts.at(-2));
    const link = page.getByRole("link", { name, exact: true });
    await link.waitFor();
    assert.equal(await link.count(), 1);
    if (entity === "Database") {
      await screenshot(page, "desktop-home-with-data");
      await link.click();
    }
  }
  assert.equal(attempts.length, 6);
});

test("the HTTP host keeps the SQLite file out of the UI assets", async (t) => {
  const { origin } = await session(t);
  assert.ok(origin);
  assert.equal((await fetch(origin + "/cells.sqlite")).status, 404);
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
    await assertAbsent(page, "Sam", "Kids");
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
  const draft = await beginDraft(page, "Sam");
  await screenshot(page, "narrow-editing-draft");
  await page.route("**/api/execute", failRequest, { times: 1 });
  await draft.press("Enter");
  const retry = button(page, "Retry save");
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
  await screenshot(page, "desktop-initial-empty-home");
});

test("a narrow Table strip scrolls and reveals each newly selected Table", async (t) => {
  const app = await session(t, { width: 390, height: 844 });
  const kids = await createRoster(app);
  const { page } = app;
  const strip = page.getByRole("navigation", { name: "Tables", exact: true });
  const links = strip.locator(".table-links");
  const create = button(strip, "Create Table");
  const activeTab = strip.locator('a[aria-current="page"]');
  const initialHeight = (await strip.boundingBox())?.height;

  async function addTable(name: string) {
    await createNamed(page, "Table", name);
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

  const draft = await editName(page, "Sam", "Taylor");
  await draft.press("Enter");
  await page.getByRole("heading", { name: "Table unavailable" }).waitFor();
  assert.equal(await page.getByRole("table").count(), 0);
  await assertAbsent(page, "Wildflower Ski Days", "Kids", "Sam", "Taylor");
});

test("dismissing a failed Name edit recovers the committed value even if the first refresh fails", async (t) => {
  const app = await session(t);
  const path = await createRoster(app);
  await app.driver.addRecord(path, "Sam");
  const { page } = app;
  let writes = 0;
  await page.route("**/api/execute", (route) => {
    writes++;
    return loseCommittedReply(route, app.origin);
  });

  const draft = await editName(page, "Sam", "Sammy");
  await draft.press("Enter");
  await button(page, "Retry save").waitFor();
  await page.route("**/api/query", failRequest, { times: 1 });
  await draft.press("Escape");
  const message = "Couldn’t refresh the Table before closing the draft.";
  await page.getByRole("alert").filter({ hasText: message }).waitFor();
  assert.equal(await draft.getAttribute("aria-describedby"), "save-status");
  assert.equal(await draft.inputValue(), "Sammy");
  assert.ok(await button(page, "Retry save").isVisible());
  await button(page, "Cancel").click();
  await draft.waitFor({ state: "hidden" });
  assert.equal(writes, 1);
  assert.deepEqual(await nameCellsFor(page).allInnerTexts(), ["Sammy"]);
  assert.ok(await page.getByText("1 record", { exact: true }).isVisible());
});

test("dismissing a failed creation dialog refreshes the committed list", async (t) => {
  const app = await session(t);
  const { page } = app;
  await app.go("/");
  await page.route("**/api/execute", (route) => loseCommittedReply(route, app.origin), { times: 1 });

  const dialog = await createNamed(page, "Organization", "Wildflower");
  await button(dialog, "Retry").waitFor();
  await button(dialog, "Cancel").click();
  const link = page.getByRole("link", { name: "Wildflower", exact: true });
  await link.waitFor();
  assert.equal(await link.count(), 1);
});

test("refreshing an acknowledged Name edit does not submit it again", async (t) => {
  const app = await session(t);
  const path = await createRoster(app);
  await app.driver.addRecord(path, "Sam");
  const { page } = app;
  let writes = 0;
  await page.route("**/api/execute", (route) => {
    writes++;
    return route.continue();
  });
  await page.route("**/api/query", failRequest, { times: 1 });
  const draft = await editName(page, "Sam", "Sammy");
  await draft.press("Enter");
  await page.getByRole("alert").getByText("Name saved. Couldn’t refresh the Table.").waitFor();
  assert.equal(await draft.inputValue(), "Sammy");
  await button(page, "Retry refresh").click();
  await draft.waitFor({ state: "hidden" });
  assert.deepEqual(await nameCellsFor(page).allInnerTexts(), ["Sammy"]);
  assert.equal(writes, 1);
});

test("a Table link waits for the draft save and leaves failures visible", async (t) => {
  const app = await session(t);
  const kids = await createRoster(app);
  const tableId = await app.driver.createTable(kids, "Seasons");
  await app.driver.addRecord(kids, "Sam");
  const { page } = app;
  const release = Promise.withResolvers<void>();
  await page.route("**/api/execute", async (route) => {
    await release.promise;
    await failRequest(route);
  }, { times: 1 });
  const seasons = page.getByRole("link", { name: "Seasons", exact: true });
  const draft = await editName(page, "Sam", "Sammy");
  try {
    await seasons.click();
    await page.getByText("Saving…", { exact: true }).waitFor();
    assert.equal(new URL(page.url()).pathname, tablePath(kids));
  } finally {
    release.resolve();
  }
  await button(page, "Retry save").waitFor();
  assert.equal(await draft.inputValue(), "Sammy");
  await button(page, "Retry save").click();
  await page.getByRole("cell", { name: "Sammy" }).waitFor();

  await editName(page, "Sammy", "Taylor");
  await seasons.click();
  await page.waitForURL("**" + tablePath({ ...kids, tableId }));
  await page.getByRole("link", { name: "Kids", exact: true }).click();
  await page.getByRole("cell", { name: "Taylor" }).waitFor();
});

test("composition and switching tabs retain the draft, and click away keeps the chosen focus", async (t) => {
  const app = await session(t);
  const path = await createRoster(app);
  await app.driver.addRecord(path, "Sam");
  const { page } = app;
  await button(page, "Add record").click();
  const draft = editorFor(page);
  await draft.and(page.locator(":focus")).waitFor();
  await draft.fill("Taylor");
  await draft.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  assert.equal(await draft.inputValue(), "Taylor");
  assert.ok(await draft.isEditable());
  assert.ok(await draft.evaluate((input) => input === document.activeElement));
  assert.deepEqual(await nameCellsFor(page).allInnerTexts(), ["Sam", ""]);

  await draft.evaluate((input) => {
    // Headless Chromium can report focus even after switching tabs.
    const hasFocus = document.hasFocus;
    document.hasFocus = () => false;
    try {
      input.blur();
    } finally {
      document.hasFocus = hasFocus;
    }
  });
  assert.equal(await draft.inputValue(), "Taylor");
  assert.ok(await draft.isEditable());
  await draft.focus();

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

  const dialog = await createNamed(page, "Table", "Seasons");
  await page.getByRole("heading", { name: "Table unavailable", exact: true }).waitFor();
  assert.equal(await dialog.count(), 0);
  assert.equal(await page.getByRole("table").count(), 0);
  await assertAbsent(page, "Wildflower Ski Days", "Kids", "Sam");
});

test("denied Database creation clears the open private Organization", async (t) => {
  const app = await session(t);
  const path = await createRoster(app);
  await app.driver.listDatabases(path);
  const { page } = app;
  assert.ok(await page.getByRole("link", { name: "Wildflower Ski Days" }).isVisible());
  await app.changeHostAccount("matt");

  const dialog = await createNamed(page, "Database", "Summer");
  await page.getByRole("heading", { name: "Organization unavailable", exact: true }).waitFor();
  assert.equal(await dialog.count(), 0);
  await assertAbsent(page, "Wildflower", "Wildflower Ski Days");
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

async function roomsSession(t: TestContext, names = ["Gallery"], viewport?: ViewportSize) {
  const repo = await publicRepoFixture();
  // Close the host before its repository, even if setup fails.
  const app = await session(t, viewport, repo).finally(() => t.after(repo.close));
  const { driver } = app;
  assert.ok(app.origin);
  const { organizationId, databaseId } = roomsPath;
  assert.equal(await driver.createDatabase({ organizationId }, "606 Arts Space"), databaseId);
  assert.equal(await driver.createTable({ organizationId, databaseId }, "Rooms"), roomsPath.tableId);
  for (const name of names) await driver.addRecord(roomsPath, name);
  return { app, repo };
}

const roomReview = (page: Page) => page.getByRole("dialog", { name: "Publish the Rooms Default View?" });
const publicationStatus = (page: Page) => page.getByRole("status", { name: "Publication status" });

async function otherRoomsTab(page: Page) {
  const tab = await page.context().newPage();
  await tab.goto(new URL(tablePath(roomsPath), page.url()).href);
  return tab;
}

async function publishRooms(tab: Page) {
  await button(tab, "Publish").click();
  await button(roomReview(tab), "Publish").click();
}

function onStatus(handle: (route: Route) => Promise<void>) {
  return (route: Route) => route.request().postDataJSON().type === "GetPublicationStatus"
    ? handle(route) : route.continue();
}

const refusePublicationStatus = onStatus((route) => route.fulfill({ status: 503, json: { error: "Unavailable" } }));

for (const [size, width, height] of [["desktop", 1440, 900], ["narrow", 390, 844]] as const) {
  test(`${size} Rooms review, publication and automatic update`, async (t) => {
    const { app, repo } = await roomsSession(t, ["Metal studio", "Wood studio", "Gallery"], { width, height });
    const { driver } = app;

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

    const { page } = app;
    await driver.openTable(roomsPath);
    await page.getByText("Private", { exact: true }).waitFor();
    const preview = await driver.previewPublication(roomsPath);
    assert.equal(preview.type, "PreviewPublication");
    assert.equal(preview.recordCount, 3);
    const review = roomReview(page);
    await screenshot(page, `${size}-publication-summary`);
    const attempts: unknown[] = [];
    await page.route("**/api/execute", async (route) => {
      const command = route.request().postDataJSON();
      if (command.type !== "PublishView") return route.continue();
      attempts.push(command);
      if (attempts.length === 1) await loseCommittedReply(route, app.origin);
      else await route.continue();
    });
    // Keep the last private status until Matt explicitly retries the lost reply.
    const privateStatus = await driver.publicationStatus(roomsPath);
    const holdStatus = onStatus((route) => route.fulfill({ json: privateStatus }));
    await page.route("**/api/query", holdStatus);
    try {
      await driver.publicationStatus(roomsPath);
      await button(review, "Publish").click();
      await button(review, "Retry").click();
      await review.waitFor({ state: "hidden" });
    } finally {
      await page.unroute("**/api/query", holdStatus);
    }
    assert.equal(attempts.length, 2);
    assert.deepEqual(attempts[0], attempts[1]);
    const status = publicationStatus(page);
    await status.getByText("Public", { exact: true }).waitFor();
    await status.getByText("Published", { exact: true }).waitFor();
    const gridLabel = page.getByText("Grid view", { exact: true });
    assert.equal(await gridLabel.evaluate((label) => {
      const text = document.createRange();
      text.selectNodeContents(label);
      return text.getClientRects().length;
    }), 1);
    await screenshot(page, `${size}-publication-published`);

    repo.controls.blocked = true;
    await driver.addRecord(roomsPath, "Pottery studio");
    await status.getByText("Update pending", { exact: true }).waitFor();
    await status.getByText("Cells will retry automatically.", { exact: true }).waitFor();
    await page.getByRole("cell", { name: "Pottery studio" }).waitFor();
    await screenshot(page, `${size}-publication-update-pending`);
    repo.controls.blocked = false;
    await status.getByText("Published", { exact: true }).waitFor();

    if (size === "desktop") {
      await app.changeHostAccount("clara");
      await page.getByRole("heading", { name: "Table unavailable" }).waitFor();
      await assertAbsent(page, "606 Arts Space", "Rooms", "Gallery", "Pottery studio", "Public");
    } else {
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    }
  });
}

function trackEdits(page: Page) {
  const edits: Command[] = [];
  page.on("request", (request) => {
    if (!request.url().endsWith("/api/execute")) return;
    const command = request.postDataJSON();
    if (command.type === "EditCell") edits.push(command);
  });
  return edits;
}

test("Rooms allows editing and retry even if the first publication status check fails", async (t) => {
  const { app: { page } } = await roomsSession(t);
  await page.route("**/api/query", refusePublicationStatus);
  await page.reload();
  await page.getByText("Couldn’t check publication status.", { exact: true }).waitFor({ timeout: 3_000 });
  const edits = trackEdits(page);
  await page.route("**/api/execute", failRequest, { times: 1 });
  const draft = await editName(page, "Gallery", "Studio");
  await draft.press("Enter");
  await page.getByRole("alert").getByText("Couldn’t save the Name.").waitFor();
  assert.equal(await draft.inputValue(), "Studio");
  await button(page, "Retry save").click();
  await page.getByRole("cell", { name: "Studio", exact: true }).waitFor();
  assert.equal(edits.length, 2);
  assert.deepEqual(edits[1], edits[0]);
  await page.unroute("**/api/query", refusePublicationStatus);
  await page.getByText("Private", { exact: true }).waitFor();
});

test("Rooms review closes when another tab makes the View public", async (t) => {
  const { app } = await roomsSession(t);
  const { page } = app;
  await button(page, "Publish").click();
  const review = roomReview(page);
  await review.getByText(/Name of the one record/).waitFor();

  const tab = await otherRoomsTab(page);
  await publishRooms(tab);

  const status = publicationStatus(page);
  await status.getByText("Public", { exact: true }).waitFor();
  await review.waitFor({ state: "hidden", timeout: 3_000 });
});

for (const outcome of ["failed write", "changed preview"] as const) {
  test(`Rooms review recovers from two Escapes during a delayed ${outcome}`, async (t) => {
    const { app } = await roomsSession(t);
    const { page } = app;
    await button(page, "Publish").click();
    const review = roomReview(page);
    await review.getByText(/Name of the one record/).waitFor();

    if (outcome === "changed preview") {
      const tab = await otherRoomsTab(page);
      const draft = await beginDraft(tab, "Pottery studio");
      await draft.press("Enter");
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
      await button(review, "Publish").click();
      await request;
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");
    } finally {
      release.resolve();
    }

    const status = publicationStatus(page);
    if (outcome === "failed write") {
      await page.route("**/api/query", refusePublicationStatus);
      await button(review, "Retry").click({ timeout: 3_000 });
      await review.waitFor({ state: "hidden" });
      await status.getByText("Public", { exact: true }).waitFor({ timeout: 3_000 });
      await status.getByText("Couldn’t check publication status.", { exact: true }).waitFor({ timeout: 3_000 });
      assert.ok(await button(page, "Add record").isEnabled());
      await page.unroute("**/api/query", refusePublicationStatus);
    } else {
      await review.getByText(/Name of all 2 records/).waitFor({ timeout: 3_000 });
      await button(review, "Publish").click();
    }
    await status.getByText("Published", { exact: true }).waitFor();
  });
}

async function publishGallery(tab: Page, repo: PublicRepoFixture) {
  await publishRooms(tab);
  await publicationStatus(tab).getByText("Published", { exact: true }).waitFor();
  const original = await repo.yaml();
  assert.match(original, /name: "Gallery"/);
  return original;
}

test("a delayed Name save succeeds when publication reaches the host first", async (t) => {
  const { app: { page }, repo } = await roomsSession(t);
  const tab = await otherRoomsTab(page);
  await page.bringToFront();
  await page.getByText("Private", { exact: true }).waitFor();
  await editName(page, "Gallery", "North Gallery");
  const edits = trackEdits(page);
  // Hold the save in transit until the other tab has made Rooms public.
  const resume = Promise.withResolvers<void>();
  await page.route("**/api/execute", async (route) => {
    await resume.promise;
    await route.continue();
  }, { times: 1 });
  const sent = page.waitForRequest("**/api/execute");
  const reply = page.waitForResponse("**/api/execute");
  await page.getByRole("columnheader", { name: "Name" }).click();
  await sent;
  let original: string;
  try {
    original = await publishGallery(tab, repo);
  } finally {
    resume.resolve();
  }
  assert.equal((await reply).status(), 200);
  await page.getByRole("cell", { name: "North Gallery", exact: true }).waitFor();
  await t.waitFor(async () => assert.equal(await repo.yaml(), original.replace('"Gallery"', '"North Gallery"')));
  assert.equal(edits.length, 1);
});

for (const outage of [false, true]) {
  test(`a Rooms draft saves once on blur after publication ${outage ? "with status unavailable" : "with Public visible"}`, async (t) => {
    const { app: { page }, repo } = await roomsSession(t);
    const tab = await otherRoomsTab(page);
    await page.bringToFront();
    await page.getByText("Private", { exact: true }).waitFor();
    const edits = trackEdits(page);
    const draft = await editName(page, "Gallery", "Studio: North");
    const unknown = page.getByText("Couldn’t check publication status.", { exact: true });
    if (outage) {
      await page.route("**/api/query", refusePublicationStatus);
      await unknown.waitFor();
      assert.equal(await page.getByText("Private", { exact: true }).count(), 0);
    }

    const original = await publishGallery(tab, repo);
    await page.bringToFront();
    if (outage) assert.ok(await unknown.isVisible());
    else await publicationStatus(page).getByText("Public", { exact: true }).waitFor();
    assert.equal(await draft.inputValue(), "Studio: North");
    assert.ok(await draft.isEditable());

    await draft.focus();
    await page.getByRole("columnheader", { name: "Name" }).click();
    await draft.waitFor({ state: "hidden", timeout: 3_000 });
    await page.getByRole("cell", { name: "Studio: North", exact: true }).waitFor();
    await t.waitFor(async () => assert.equal(await repo.yaml(), original.replace('"Gallery"', '"Studio: North"')));
    assert.equal(edits.length, 1);

    if (outage) {
      await page.unroute("**/api/query", refusePublicationStatus);
      const status = publicationStatus(page);
      await status.getByText("Published", { exact: true }).waitFor();
      await page.route("**/api/query", refusePublicationStatus);
      await unknown.waitFor();
      assert.ok(await status.getByText("Public", { exact: true }).isVisible());
      assert.equal(await status.getByText("Published", { exact: true }).count(), 0);
      assert.ok(await button(page, "Add record").isEnabled());
    }
  });
}

test("Bryan signs out without ending Clara’s browser session or Matt’s MCP authority", async (t) => {
  const fixture = await joinFixture(false, "browser");
  t.after(fixture.close);
  await fixture.setup.inviteClara();
  await fixture.setup.inviteBryan();
  const driver = await fixture.start();

  assert.equal(await driver.claraSystemInvitationStatus(), "Pending");
  await driver.acceptClaraSystemInvitation();
  const clara = await driver.claraAccount();
  assert.ok(clara);
  await driver.acceptBryanSystemInvitation();
  const bryan = await driver.bryanAccount();
  assert.ok(bryan);
  assert.notEqual(bryan.id, clara.id);

  await driver.bryanSignOut();
  assert.equal((await driver.claraAccount())?.id, clara.id);
  assert.deepEqual((await driver.invitations()).map(({ status }) => status), ["Accepted", "Accepted"]);
});

async function openOAuthSignIn(t: TestContext, person: "Bryan" | "Clara") {
  const actor = person === "Clara" ? { did: claraDid, handle: "clara.test" } : bryan;
  let origin = "";
  const fixture = await joinFixture(false, "browser", fictionalOAuth(() => origin, actor));
  t.after(fixture.close);
  if (person === "Clara") await fixture.setup.claraJoined();
  else await fixture.setup.configureSystemOperator();
  const browser = await chromium.launch({ executablePath: process.env.CELLS_CHROMIUM_EXECUTABLE });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(3000);
  origin = fixture.origin();
  await page.goto(origin);
  await button(page, "Continue with an existing AT Protocol account").click();
  await page.getByLabel("Handle", { exact: true }).fill(actor.handle);
  return page;
}

test("Bryan sees how to join immediately after OAuth without ever being offered Sign in", async t => {
  const page = await openOAuthSignIn(t, "Bryan");
  await page.addInitScript(() => {
    if (location.pathname !== "/identity") return;
    new MutationObserver(() => {
      for (const element of document.querySelectorAll("h1, button")) {
        if (["Sign in", "Sign in with this account?"].includes(element.textContent ?? "")) {
          document.body.dataset.offeredSignIn = "yes";
        }
      }
    }).observe(document, { childList: true, subtree: true, characterData: true });
  });
  await button(page, "Continue with handle").click();
  await page.waitForURL("**/identity");
  await page.getByRole("heading", { name: /haven’t joined Cells yet/ }).waitFor();
  assert.equal(await page.locator("body").getAttribute("data-offered-sign-in"), null);
  assert.equal(await button(page, "Sign in").count(), 0);
  await page.getByText(/open your System invitation link/i).waitFor();
  await page.getByText("Ask @mattwynne.net on Bluesky for an invite").waitFor();
  await capture(page, "invitation-needed");
  await button(page, "Cancel").click();
  await page.getByRole("heading", { name: "Sign in to Cells" }).waitFor();
});

test("Clara can cancel a stale OAuth review after Sign in fails", async t => {
  const page = await openOAuthSignIn(t, "Clara");
  await button(page, "Continue with handle").click();
  await page.getByRole("heading", { name: "Sign in with this account?" }).waitFor();
  await page.context().clearCookies({ name: "cells_identity_attempt" });
  await button(page, "Sign in").click();
  assert.match(await page.getByRole("alert").innerText(), /Couldn’t complete this sign-in/);
  await button(page, "Cancel").click();
  await page.getByRole("heading", { name: "Sign in to Cells" }).waitFor();
});

test("Clara connects her assistant with email when AT Protocol sign-in is also offered", async (t) => {
  const fixture = await joinFixture(false, "browser", {
    async start() { assert.fail("Clara uses her local credentials"); },
    async complete() { assert.fail("Clara uses her local credentials"); },
  });
  t.after(fixture.close);
  const original = await fixture.setup.claraJoined();
  const driver = await fixture.start();

  await driver.claraSignIn();
  assert.equal((await driver.claraAccount())?.id, original);
});

test("a signed-in Database lets Clara edit a Table and sign-out invalidates the old tab", async t => {
  const clara = { id: randomUUID(), did: "did:plc:clara", email: "clara@example.test", organizations: [] as [] };
  const app = createCells({ accountId: clara.id, newId: randomUUID, store: openMemoryStore() });
  const organizationId = randomUUID();
  await app.execute({ type: "CreateOrganization", id: organizationId, name: "Wildflower" });
  await app.execute({ type: "CreateDatabase", organizationId, id: randomUUID(), name: "Ski Days" });
  const web = await listenJoinWeb(createJoinSessions(async () => clara, () => new Date()), {
    async signIn() { return clara; },
    async acceptSystemInvitation() { throw new Unavailable(); },
    async inspectSystemInvitation() { throw new Unavailable(); },
  }, 0, undefined, () => app);
  t.after(web.close);
  const browser = await chromium.launch({ executablePath: process.env.CELLS_CHROMIUM_EXECUTABLE });
  t.after(() => browser.close());
  const page = await (await browser.newContext()).newPage();
  page.setDefaultTimeout(3000);
  await page.goto(web.origin);
  await page.getByLabel("Email").fill(clara.email);
  await page.getByLabel("Password").fill("fictional");
  await button(page, "Sign in").click();
  await page.getByRole("link", { name: "Ski Days" }).click();
  await page.getByText("No Tables yet").waitFor();
  await createNamed(page, "Table", "Hills");
  await (await beginDraft(page, "Pine Ridge")).press("Enter");
  await page.getByRole("cell", { name: "Pine Ridge" }).waitFor();
  await page.reload();
  await page.getByRole("cell", { name: "Pine Ridge" }).waitFor();

  const signOut = await page.context().newPage();
  await signOut.goto(web.origin);
  await button(signOut, "Sign out").click();
  await page.getByLabel("Email").waitFor();
  await assertAbsent(page, "Hills", "Ski Days", "Pine Ridge");
});

test("an anonymous public View shows only published records even with a session cookie", async t => {
  const path = "/wildflower/views/hills";
  const view = {
    name: "Hills", publisher: "Wildflower", uri: "at://did:plc:group/social.cells.view/hills",
    origin: "http://127.0.0.1:2584", collection: "social.cells.wildflower.views.hills",
    rows: [{ id: "a", name: "Pine Ridge" }, { id: "b", name: "" }],
  };
  const unavailable = async (): Promise<never> => { throw new Unavailable(); };
  const cells = Object.assign(() => assert.fail("No private requests on a public page"), {
    async readPublic(requested: string) {
      if (requested !== path) throw new Unavailable();
      return view;
    },
  });
  const web = await listenJoinWeb(createJoinSessions(unavailable, () => new Date()), {
    signIn: unavailable, acceptSystemInvitation: unavailable, inspectSystemInvitation: unavailable,
  }, 0, undefined, cells);
  t.after(web.close);
  const browser = await chromium.launch({ executablePath: process.env.CELLS_CHROMIUM_EXECUTABLE });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 620 } });
  page.setDefaultTimeout(3000);
  await page.context().addCookies([{ name: "cells_join_session", value: "private", url: web.origin }]);
  const api: string[] = [];
  page.on("request", request => { if (request.url().includes("/api/")) api.push(request.url()); });
  const read = page.waitForResponse(web.origin + "/api/public-view");
  const response = await page.goto(web.origin + path);
  assert.equal(response?.status(), 200);
  assert.equal(await (await read).request().headerValue("cookie"), null);
  await page.getByRole("heading", { name: "Hills" }).waitFor();
  await page.getByText("Published by Wildflower", { exact: true }).waitFor();
  assert.deepEqual(await page.getByRole("cell").allTextContents(), ["Pine Ridge", ""]);
  assert.deepEqual(api, [web.origin + "/api/public-view"]);
  assert.equal(await page.locator("input, textarea, button, nav, [contenteditable]").count(), 0);
  await page.getByText("AT Protocol", { exact: true }).click();
  for (const value of [view.uri, view.origin, view.collection]) await page.getByText(value, { exact: true }).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await screenshot(page, "narrow-public-view");
  view.rows = [];
  await page.reload();
  await page.getByRole("columnheader", { name: "Name" }).waitFor();
  assert.equal(await page.getByRole("cell").count(), 0);
  await page.goto(web.origin + "/wildflower/views/kids");
  await page.getByText("View unavailable").waitFor();
  await assertAbsent(page, "Wildflower", "Hills", "Kids");
});

test("provider consent returns to the Table and Copy link waits for verification", async t => {
  const path = { organizationId: randomUUID(), databaseId: randomUUID(), tableId: randomUUID() };
  const person = { did: "did:plc:clara", handle: "clara.test" };
  let origin = "";
  const identity = createIdentity({ store: openMemoryStore(), emails: openMemorySystemInvitationEmails(),
    operatorDid: person.did, origin: () => origin, now: () => new Date(),
    async submit() { assert.fail("The operator does not need a System invitation"); },
  });
  const clara = { ...await identity.signIn(person.did), email: "clara@example.test", organizations: [] as [] };
  const { existing } = createJoinAccounts(identity, { oauth: fictionalOAuth(() => origin, person) });
  const destination = {
    repo: "did:plc:abcdefghijklmnopqrstuvwx", origin: "http://127.0.0.1:2584", collection: "social.cells.wildflower.views.hills",
  };
  const app = createCells({
    accountId: clara.id, newId: randomUUID, store: openMemoryStore(), publishing: { path, destination },
  });
  const { organizationId, databaseId, tableId } = path;
  await app.execute({ type: "CreateOrganization", id: organizationId, name: "Wildflower" });
  await app.execute({ type: "CreateDatabase", organizationId, id: databaseId, name: "Ski Days" });
  await app.execute({ type: "CreateTable", organizationId, databaseId, id: tableId, name: "Hills" });
  let approval: PublishView | undefined;
  let submissions = 0;
  let previousReview: { cookie: string; path: string } | undefined;
  let firstAttempt = true;
  let verified: string | undefined = undefined;
  let blocked = false;
  const cells = Object.assign(() => ({
    ...app,
    async query(query: Query) {
      const status = await app.query(query);
      if (status.type !== "GetPublicationStatus" || !verified) return status;
      return { ...status, phase: blocked ? "Update pending" as const : "Published" as const, blocked,
        completedRevision: status.revision, url: verified };
    },
    async publishView(command: PublishView) {
      approval = command;
      submissions++;
      return { authorize: "/authorize#publish" };
    },
  }), {
    consent: {
      review() { return "Publish Hills"; },
      async start() { return "/api/group/callback"; },
      async complete(cookie: string) {
        if (!approval) throw new Unavailable();
        if (firstAttempt) {
          firstAttempt = false;
          await app.execute({ type: "AddRecord", ...path, name: "Birch Hill", id: randomUUID() });
        }
        const result = await app.publishView(approval);
        if (result.type === "ReviewRequired") {
          previousReview = { cookie, path: tablePath(path) + "?review=publication" };
          return previousReview.path;
        }
        return tablePath(path);
      },
      publicationReturn(cookie: string, path: string) {
        if (previousReview?.cookie === cookie && previousReview.path === path) return { path, accountId: clara.id };
      },
    },
  });
  const web = await listenJoinWeb(createJoinSessions(async () => clara, () => new Date()), {
    existing,
    async signIn() { return clara; },
    async acceptSystemInvitation() { throw new Unavailable(); },
    async inspectSystemInvitation() { throw new Unavailable(); },
  }, 0, undefined, cells);
  t.after(web.close);
  origin = web.origin;
  const browser = await chromium.launch({ executablePath: process.env.CELLS_CHROMIUM_EXECUTABLE });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 620 }, permissions: ["clipboard-read", "clipboard-write"] });
  page.setDefaultTimeout(3000);
  const url = web.origin + tablePath(path);
  await page.goto(url);
  await page.getByLabel("Email").fill(clara.email);
  await page.getByLabel("Password").fill("fictional");
  await button(page, "Sign in").click();
  await button(page, "Publish").click();
  const review = page.getByRole("dialog", { name: "Publish the Hills Default View?" });
  await review.getByText("Private Database — Ski Days").waitFor();
  await review.getByText(/Hills · Published by Wildflower/).waitFor();
  await button(review, "Publish").click();
  await page.getByText("Publish Hills", { exact: true }).waitFor();
  await page.context().clearCookies({ name: "cells_join_session" });
  await button(page, "Continue to provider").click();
  await page.getByText("Sign in to review the publication again.").waitFor();
  await button(page, "Continue with an existing AT Protocol account").click();
  await page.getByLabel("Handle", { exact: true }).fill(person.handle);
  await button(page, "Continue with handle").click();
  await page.getByRole("heading", { name: "Sign in with this account?" }).waitFor();
  await button(page, "Sign in").click();
  await review.getByText(/Name of the one record/).waitFor();
  assert.equal(submissions, 1);
  await review.getByText(/View changed/).waitFor();
  await button(review, "Cancel").click();
  await review.waitFor({ state: "detached" });
  await page.reload();
  await page.getByRole("cell", { name: "Birch Hill" }).waitFor();
  await button(page, "Publish").click();
  await button(review, "Publish").click();
  await button(page, "Continue to provider").click();
  await page.getByText("Publishing…").waitFor();
  assert.equal(page.url(), url);
  assert.equal(await button(page, "Copy link").count(), 0);
  verified = web.origin + "/wildflower/views/hills";
  await button(page, "Copy link").click();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), verified);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await screenshot(page, "narrow-sharing");
  blocked = true;
  await page.getByText(/Publishing blocked/).waitFor();
  assert.equal(await page.getByText(/retry automatically/).count(), 0);
  await page.setViewportSize({ width: 1024, height: 600 });
  await screenshot(page, "desktop-sharing-blocked");
});

test("Clara can disconnect an assistant after signing out and back in", async t => {
  const fixture = await organizationFixture("browser");
  t.after(fixture.close);
  const { path } = await fixture.setup.create("Wildflower", "Ski Days");
  const { page, connectorOrigin, signIn, open } = await fixture.start();
  assert.ok(page);
  const client = assistant(connectorOrigin);
  t.after(client.close);
  const tab = await page.context().newPage();
  tab.setDefaultTimeout(5000);
  await tab.goto((await client.handoff()).href);
  await button(tab, "Connect Claude as clara@example.test").waitFor();
  await capture(tab, "connect-signed-in");
  await client.approve(tab);
  await button(page, "Refresh connections").click();
  await button(page, "Disconnect Claude").waitFor();
  await button(page, "Sign out").click();
  await page.getByLabel("Email").waitFor();
  assert.deepEqual((await client.tool("list_tables", path)).structuredContent, { type: "ListTables", databaseName: "Ski Days", tables: [] });
  await signIn("Clara");
  await button(page, "Disconnect Claude").waitFor();
  await capture(page, "connected-assistants");
  await button(page, "Disconnect Claude").click();
  await page.getByText("No connected assistants.").waitFor();
  await assert.rejects(client.tool("list_tables", path));
  await open(path, "Ski Days");
});
