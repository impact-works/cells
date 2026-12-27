import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import type { DatabasePath, NamedEntity, PublicationPreview, PublicationStatus, PublishView, PublishViewResult, TablePath } from "@cells/application";
import { chromium, type Browser, type BrowserContext, type BrowserServer, type Locator, type Page, type ViewportSize } from "playwright";
import type { Driver, TableResult, TestAccount } from "./world.js";
import { roomsPath, type PublicRepoFixture } from "./public-repo.js";

async function within<T>(work: Promise<T>, milliseconds: number, action: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([work, new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error(`Timed out ${action}`)), milliseconds);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

async function startHost(file: string, account: TestAccount, port = "0", repo?: PublicRepoFixture) {
  const entry = repo ? "./publishing-host.ts" : "../../packages/local/src/http.ts";
  const launcher = fileURLToPath(new URL(entry, import.meta.url));
  const child = spawn(process.execPath, ["--import", "tsx", launcher, file, account, port], {
    env: { ...process.env, CELLS_STORAGE: "sqlite", ...repo?.env },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const exited = once(child, "exit");
  const lines = createInterface({ input: child.stdout });
  const ready = once(lines, "line", { signal: AbortSignal.timeout(20_000) }).then(([line]) => {
    assert.match(line, /^Cells is listening at http:\/\/127\.0\.0\.1:\d+$/);
    return line.split(" ").at(-1) as string;
  });
  async function stop() {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
    try {
      return await within(exited, 4_000, "stopping the Cells host");
    } catch (error) {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill("SIGKILL");
        await within(exited, 2_000, "reaping the Cells host");
      }
      throw error;
    } finally {
      lines.close();
    }
  }
  const close = async () => assert.deepEqual(await stop(), [0, null]);
  try {
    const origin = await Promise.race([
      ready,
      exited.then(() => { throw new Error("Cells exited before it was ready"); }),
    ]);
    return { origin, close };
  } catch (error) {
    await stop().catch(() => undefined);
    throw error;
  }
}

export const databasePath = ({ organizationId, databaseId }: DatabasePath) =>
  `/organizations/${organizationId}/databases/${databaseId}`;
export const tablePath = (path: TablePath) => `${databasePath(path)}/tables/${path.tableId}`;
export const nameCellsFor = (page: Page) => page.getByRole("cell").and(page.locator("[data-field-id]"));
export const editorFor = (page: Page) => page.getByRole("textbox", { name: "Record name" });

export function button(scope: Page | Locator, name: string) {
  return scope.getByRole("button", { name, exact: true });
}

export async function beginDraft(page: Page, name: string) {
  await button(page, "Add record").click();
  const draft = editorFor(page);
  await draft.fill(name);
  return draft;
}

export async function createNamed(page: Page, entity: string, name: string) {
  await button(page, `Create ${entity}`).click();
  const dialog = page.getByRole("dialog", { name: `Create ${entity}`, exact: true });
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill(name);
  await button(dialog, "Create").click();
  return dialog;
}

export async function assertAbsent(page: Page, ...labels: string[]) {
  for (const label of labels) assert.equal(await page.getByText(label, { exact: true }).count(), 0);
}

async function visibleEntity(link: Locator): Promise<NamedEntity> {
  await link.waitFor();
  const href = await link.getAttribute("href");
  const id = href?.split("/").at(-1);
  assert.ok(id);
  return { id, name: await link.innerText() };
}

async function visibleEntities(links: Locator) {
  return Promise.all((await links.all()).map(visibleEntity));
}

const tables = (page: Page) => page.getByRole("navigation", { name: "Tables", exact: true });
const grid = (page: Page) => page.getByRole("table", { name: "Grid view", exact: true });
const unavailable = (page: Page) => page.getByText("Table unavailable", { exact: true });

async function observeTable(page: Page, path: TablePath): Promise<TableResult> {
  const view = grid(page);
  await view.or(unavailable(page)).waitFor();
  if (await unavailable(page).isVisible()) {
    assert.equal(await unavailable(page).count(), 1);
    await assertAbsent(page, "Wildflower", "Wildflower Ski Days", "Kids", "Sam");
    return { type: "Unavailable" };
  }

  const table = await visibleEntity(tables(page).locator('a[aria-current="page"]'));
  assert.equal(table.id, path.tableId);
  const header = view.locator("th[data-field-id]");
  assert.equal(await header.count(), 1);
  const fieldId = await header.getAttribute("data-field-id");
  assert.ok(fieldId);
  assert.ok(await header.getByTitle("Text").isVisible());
  assert.equal(await header.getByText("Name", { exact: true }).innerText(), "Name");

  const rows = await view.locator("tr[data-record-id]").all();
  const records = await Promise.all(rows.map(async (row) => {
    assert.ok(await row.isVisible());
    const id = await row.getAttribute("data-record-id");
    assert.ok(id);
    const name = await row.locator(`td[data-field-id="${fieldId}"]`).textContent();
    assert.ok(name !== null);
    return { id, values: { [fieldId]: name } };
  }));
  return { type: "OpenTable", table, fields: [{ id: fieldId, name: "Name", type: "Text" }], records };
}

async function stopBrowser(server?: BrowserServer) {
  if (!server) return;
  try {
    await within(server.close(), 4_000, "closing Chromium");
  } catch (error) {
    await within(server.kill(), 2_000, "reaping Chromium");
    throw error;
  }
}

export async function openBrowser(viewport: ViewportSize = { width: 1440, height: 900 }, repo?: PublicRepoFixture) {
  const directory = await mkdtemp(join(tmpdir(), "cells-browser-"));
  const file = join(directory, "cells.sqlite");
  let browser: Browser | undefined;
  let browserServer: BrowserServer | undefined;
  let context: BrowserContext | undefined;
  let host: Awaited<ReturnType<typeof startHost>> | undefined;
  let account: TestAccount = repo ? "matt" : "colleen";
  let page: Page;

  async function stopHost() {
    const previousContext = context;
    const previousHost = host;
    context = undefined;
    host = undefined;
    try {
      if (previousContext) await within(previousContext.close(), 4_000, "closing the browser context");
    } finally {
      await previousHost?.close();
    }
  }

  async function reopen(as = account) {
    await stopHost();
    assert.ok(browser);
    account = as;
    host = await startHost(file, account, "0", repo);
    context = await within(browser.newContext({ viewport }), 5_000, "opening the browser context");
    page = await within(context.newPage(), 5_000, "opening the browser page");
    page.setDefaultTimeout(10_000);
  }

  async function changeHostAccount(as: TestAccount) {
    assert.ok(host);
    const previous = host;
    host = undefined;
    await previous.close();
    host = await startHost(file, as, new URL(previous.origin).port, repo);
    account = as;
  }

  async function go(path: string, target = page) {
    assert.ok(host);
    await target.goto(host.origin + path);
  }
  const organizations = () => page.getByRole("navigation", { name: "Organizations", exact: true });
  const databases = () => page.getByRole("region", { name: "Databases", exact: true });

  async function visibleHome() {
    await go("/");
    await organizations().waitFor();
  }

  async function findOrganization(id: string) {
    await visibleHome();
    await organizations().locator(`a[href="/organizations/${id}"]`).click();
    await databases().waitFor();
  }

  async function findDatabase(path: DatabasePath) {
    await findOrganization(path.organizationId);
    await databases().locator(`a[href="${databasePath(path)}"]`).click();
    await tables(page).waitFor();
  }

  async function create(entity: string, name: string, id?: string) {
    if (id) await page.route("**/api/execute", async (route) => {
      const command = route.request().postDataJSON();
      assert.equal(command.type, `Create${entity}`);
      await route.continue({ postData: JSON.stringify({ ...command, id }) });
    }, { times: 1 });
    const dialog = await createNamed(page, entity, name);
    await dialog.waitFor({ state: "hidden" });
  }

  async function openTable(target: Page, path: TablePath) {
    const url = target.url();
    const table = tablePath(path);
    if (!url.endsWith(table)) {
      const database = databasePath(path);
      const inDatabase = url.endsWith(database) || url.includes(database + "/tables/");
      const link = tables(target).locator(`a[href="${table}"]`);
      if (inDatabase && await link.count() === 1) await link.click();
      else await go(table, target);
    }
    return observeTable(target, path);
  }

  async function addRecord(target: Page, path: TablePath, name: string) {
    await openTable(target, path);
    const draft = await beginDraft(target, name);
    await draft.press("Enter");
    await draft.waitFor({ state: "hidden" });
    const saved = await observeTable(target, path);
    assert.equal(saved.type, "OpenTable");
    const last = saved.records.at(-1);
    const field = saved.fields[0];
    assert.ok(last && field);
    assert.equal(last.values[field.id], name);
    return last.id;
  }

  const review = () => page.getByRole("dialog", { name: /Publish the .* Default View/ });

  function submitPublication(command: PublishView) {
    return page.evaluate(async (body) => {
      const response = await fetch("/api/execute", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      return { status: response.status, body: await response.json() as unknown };
    }, command);
  }

  async function assertSummary(preview: PublicationPreview) {
    await review().getByRole("heading", { name: `Publish the ${preview.tableName} Default View?` }).waitFor();
    await review().getByText(`${preview.organizationName} · ${preview.databaseName}`, { exact: true }).waitFor();
    await review().getByText(preview.message, { exact: true }).waitFor();
  }

  type Responses = {
    PreviewPublication: PublicationPreview;
    PublishView: PublishViewResult;
    GetPublicationStatus: PublicationStatus;
  };
  async function responseFor<T extends keyof Responses>(type: T, tableId?: string): Promise<Responses[T]> {
    const endpoint = type === "PublishView" ? "/api/execute" : "/api/query";
    const response = await page.waitForResponse((candidate) => {
      if (!candidate.url().endsWith(endpoint)) return false;
      const request = candidate.request().postDataJSON();
      return request.type === type && (tableId === undefined || request.tableId === tableId);
    });
    assert.equal(response.status(), 200);
    return response.json();
  }

  const driver: Driver = {
    stop: stopHost,
    async previewPublication(path) {
      if ((await driver.openTable(path)).type === "Unavailable") {
        assert.equal(await button(page, "Publish").count(), 0);
        assert.equal(await review().count(), 0);
        await assertAbsent(page, "606 Arts Space", "Rooms", "Tenants");
        return { type: "Unavailable" };
      }
      const [preview] = await Promise.all([responseFor("PreviewPublication"), button(page, "Publish").click()]);
      await assertSummary(preview);
      return preview;
    },
    async cancelPublication() {
      await button(review(), "Cancel").click();
      await review().waitFor({ state: "hidden" });
    },
    async publishView(command) {
      if (await unavailable(page).isVisible()) {
        const denied = await submitPublication(command);
        const missing = await submitPublication({ ...command, tableId: randomUUID() });
        assert.deepEqual(denied, missing);
        assert.deepEqual(denied, { status: 404, body: { error: "Unavailable" } });
        return { type: "Unavailable" };
      }
      if (!(await review().isVisible())) {
        // Re-send the confirmed request after losing the reply.
        const response = await submitPublication(command);
        assert.equal(response.status, 200);
        return response.body as PublishViewResult;
      }
      const [outcome] = await Promise.all([responseFor("PublishView"), button(review(), "Publish").click()]);
      if (outcome.type === "ReviewRequired") await assertSummary(outcome.preview);
      else await review().waitFor({ state: "hidden" });
      return outcome;
    },
    async publicationStatus(path) {
      const onTable = page.url().endsWith(tablePath(path));
      const privateGrid = onTable && !repo;
      const [status] = await Promise.all([
        responseFor("GetPublicationStatus", path.tableId),
        privateGrid ? page.reload() : onTable ? undefined : driver.openTable(path),
      ]);
      return status;
    },
    async observePublicationStatus(status) {
      const progress = page.getByRole("status", { name: "Publication status" });
      if (status.phase === "Private") return assert.equal(await progress.count(), 0);
      const phase = status.phase === "Publishing" ? "Publishing…" : status.phase;
      await progress.getByText("Public", { exact: true }).waitFor();
      await progress.getByText(phase, { exact: true }).waitFor();
      if (status.retrying) await progress.getByText("Cells will retry automatically.", { exact: true }).waitFor();
    },
    useAccount: reopen,
    async createOrganization(name) {
      await visibleHome();
      await create("Organization", name);
      const organization = await visibleEntity(organizations().locator('a[aria-current="page"]'));
      assert.equal(organization.name, name);
      return organization.id;
    },
    async createDatabase(path, name) {
      await findOrganization(path.organizationId);
      await create("Database", name, repo && roomsPath.databaseId);
      const tile = databases().getByRole("link", { name, exact: true }).last();
      return (await visibleEntity(tile)).id;
    },
    async createTable(path, name) {
      await findDatabase(path);
      const first = await tables(page).getByRole("link").count() === 0;
      await create("Table", name, repo && first ? roomsPath.tableId : undefined);
      await grid(page).waitFor();
      const table = await visibleEntity(tables(page).locator('a[aria-current="page"]'));
      assert.equal(table.name, name);
      return table.id;
    },
    async addRecord(path, name) {
      if (!(await review().isVisible())) return addRecord(page, path, name);
      // Add the intervening Room in a second tab while the review stays open.
      assert.ok(context);
      const tab = await context.newPage();
      try {
        return await addRecord(tab, path, name);
      } finally {
        await tab.close();
      }
    },
    async editCell(path, recordId, fieldId, value) {
      assert.equal((await openTable(page, path)).type, "OpenTable");
      const cell = nameCellsFor(page).and(page.locator(`tr[data-record-id="${recordId}"] td[data-field-id="${fieldId}"]`));
      await cell.dblclick();
      const draft = editorFor(page);
      await draft.fill(value, { timeout: 3_000 });
      await draft.press("Enter");
      await draft.waitFor({ state: "hidden" });
      assert.equal(await cell.textContent(), value);
    },
    async listOrganizations() {
      await visibleHome();
      return visibleEntities(organizations().getByRole("link"));
    },
    async listDatabases(path) {
      await findOrganization(path.organizationId);
      return visibleEntities(databases().getByRole("link"));
    },
    async listTables(path) {
      await findDatabase(path);
      return visibleEntities(tables(page).getByRole("link"));
    },
    openTable: (path) => openTable(page, path),
    restart: () => reopen(),
    async close() {
      try {
        await stopHost();
      } finally {
        try {
          await stopBrowser(browserServer);
        } finally {
          await rm(directory, { recursive: true, force: true });
        }
      }
    },
  };

  try {
    browserServer = await chromium.launchServer({
      host: "127.0.0.1",
      executablePath: process.env.CELLS_CHROMIUM_EXECUTABLE,
      timeout: 20_000,
    });
    browser = await chromium.connect(browserServer.wsEndpoint(), { timeout: 5_000 });
    await reopen();
    return { driver, get page() { return page; }, get origin() { return host?.origin; }, file, go, stopHost, changeHostAccount };
  } catch (error) {
    await driver.close().catch(() => undefined);
    throw error;
  }
}

export async function screenshot(page: Page, name: string) {
  const directory = process.env.CELLS_SCREENSHOTS;
  if (!directory) return;
  await mkdir(directory, { recursive: true });
  await page.screenshot({
    path: join(directory, name + ".png"),
    animations: "disabled",
    scale: "css",
  });
}
