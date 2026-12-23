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
import type { PrivateTableDriver, TableResult, TestAccount } from "./world.js";

import { roomsPath, type PublicRepoFixture } from "./public-repo.js";
import type { PublishingDriver } from "./publishing.js";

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
    env: { ...process.env, CELLS_STORAGE: "sqlite", ...(repo && {
      CELLS_TEST_DESTINATION: JSON.stringify(repo.destination), CELLS_TEST_WRITE_TOKEN: repo.writeToken,
    }) },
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

async function visibleEntities(links: Locator): Promise<NamedEntity[]> {
  return Promise.all((await links.all()).map(async (link) => {
    assert.ok(await link.isVisible());
    const href = await link.getAttribute("href");
    const id = href?.split("/").at(-1);
    assert.ok(id);
    return { id, name: await link.innerText() };
  }));
}

export async function openBrowser(viewport: ViewportSize = { width: 1440, height: 900 }, repo?: PublicRepoFixture) {
  const directory = await mkdtemp(join(tmpdir(), "cells-browser-"));
  const file = join(directory, "cells.sqlite");
  let browser: Browser | undefined;
  let browserServer: BrowserServer | undefined;
  let context: BrowserContext | undefined;
  let host: Awaited<ReturnType<typeof startHost>> | undefined;
  let account: TestAccount = "colleen";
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

  async function go(path: string) {
    assert.ok(host);
    await page.goto(host.origin + path);
  }
  const organizations = () => page.getByRole("navigation", { name: "Organizations", exact: true });
  const databases = () => page.getByRole("region", { name: "Databases", exact: true });
  const tables = () => page.getByRole("navigation", { name: "Tables", exact: true });
  const grid = () => page.getByRole("table", { name: "Grid view", exact: true });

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
    await tables().waitFor();
  }

  async function create(entity: string, name: string, id?: string) {
    if (id) await page.route("**/api/execute", async (route) => {
      const command = route.request().postDataJSON();
      assert.equal(command.type, `Create${entity}`);
      await route.continue({ postData: JSON.stringify({ ...command, id }) });
    }, { times: 1 });
    await page.getByRole("button", { name: `Create ${entity}`, exact: true }).click();
    const dialog = page.getByRole("dialog", { name: `Create ${entity}`, exact: true });
    await dialog.getByRole("textbox", { name: "Name", exact: true }).fill(name);
    await dialog.getByRole("button", { name: "Create", exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
  }

  async function observeTable(path: TablePath): Promise<TableResult> {
    const unavailable = page.getByText("Table unavailable", { exact: true });
    await grid().or(unavailable).waitFor();
    if (await unavailable.isVisible()) {
      assert.equal(await unavailable.count(), 1);
      for (const privateName of ["Wildflower", "Wildflower Ski Days", "Kids", "Sam"]) {
        assert.equal(await page.getByText(privateName, { exact: true }).count(), 0);
      }
      return { type: "Unavailable" };
    }

    const [table] = await visibleEntities(tables().locator('a[aria-current="page"]'));
    assert.ok(table);
    assert.equal(table.id, path.tableId);
    const fields = await Promise.all((await grid().locator("th[data-field-id]").all()).map(async (header) => {
      const id = await header.getAttribute("data-field-id");
      assert.ok(id);
      assert.ok(await header.getByTitle("Text").isVisible());
      assert.equal(await header.getByText("Name", { exact: true }).innerText(), "Name");
      return { id, name: "Name", type: "Text" } as const;
    }));
    assert.equal(fields.length, 1);
    const records = await Promise.all((await grid().locator("tr[data-record-id]").all()).map(async (row) => {
      assert.ok(await row.isVisible());
      const id = await row.getAttribute("data-record-id");
      assert.ok(id);
      const values = Object.fromEntries(await Promise.all(fields.map(async (field) =>
        [field.id, await row.locator(`td[data-field-id="${field.id}"]`).innerText()],
      )));
      return { id, values };
    }));
    return { type: "OpenTable", table, fields, records };
  }

  async function addRecord(path: TablePath, name: string) {
    await driver.openTable(path);
    await page.getByRole("button", { name: "Add record", exact: true }).click();
    const draft = editorFor(page);
    await draft.fill(name);
    await draft.press("Enter");
    await draft.waitFor({ state: "hidden" });
    const saved = await observeTable(path);
    assert.equal(saved.type, "OpenTable");
    const last = saved.records.at(-1);
    assert.ok(last);
    return last.id;
  }

  const review = () => page.getByRole("dialog", { name: /Publish the .* Default View/ });
  const progress = () => page.getByRole("status", { name: "Publication status" });
  const unavailable = () => page.getByText("Table unavailable", { exact: true });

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

  const driver: PublishingDriver = {
    stop: stopHost,
    async previewPublication(path) {
      if ((await driver.openTable(path)).type === "Unavailable") {
        assert.equal(await page.getByRole("button", { name: "Publish", exact: true }).count(), 0);
        assert.equal(await review().count(), 0);
        for (const name of ["606 Arts Space", "Rooms", "Tenants"]) {
          assert.equal(await page.getByText(name, { exact: true }).count(), 0);
        }
        return { type: "Unavailable" };
      }
      const result = page.waitForResponse((response) => response.url().endsWith("/api/query")
        && response.request().postDataJSON().type === "PreviewPublication");
      await page.getByRole("button", { name: "Publish", exact: true }).click();
      const response = await result;
      assert.equal(response.status(), 200);
      const preview: PublicationPreview = await response.json();
      await assertSummary(preview);
      return preview;
    },
    async cancelPublication() {
      await review().getByRole("button", { name: "Cancel", exact: true }).click();
      await review().waitFor({ state: "hidden" });
    },
    async publishView(command) {
      if (await unavailable().isVisible()) {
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
      const result = page.waitForResponse((response) => response.url().endsWith("/api/execute")
        && response.request().postDataJSON().type === "PublishView");
      await review().getByRole("button", { name: "Publish", exact: true }).click();
      const response = await result;
      assert.equal(response.status(), 200);
      const outcome: PublishViewResult = await response.json();
      if (outcome.type === "ReviewRequired") await assertSummary(outcome.preview);
      else await review().waitFor({ state: "hidden" });
      return outcome;
    },
    async publicationStatus(path) {
      const received = page.waitForResponse((candidate) => candidate.url().endsWith("/api/query")
        && candidate.request().postDataJSON().type === "GetPublicationStatus"
        && candidate.request().postDataJSON().tableId === path.tableId);
      if (!page.url().endsWith(tablePath(path))) await driver.openTable(path);
      const response = await received;
      assert.equal(response.status(), 200);
      return response.json() as Promise<PublicationStatus>;
    },
    async observePublicationStatus(status) {
      if (status.phase !== "Private") {
        await progress().getByText("Public", { exact: true }).waitFor();
        await progress().getByText(status.phase === "Publishing" ? "Publishing…" : status.phase, { exact: true }).waitFor();
        if (status.retrying) await progress().getByText("Cells will retry automatically.", { exact: true }).waitFor();
      } else assert.equal(await progress().count(), 0);
    },
    useAccount: reopen,
    async createOrganization(name) {
      await visibleHome();
      await create("Organization", name);
      const link = organizations().locator('a[aria-current="page"]');
      await link.waitFor();
      const [organization] = await visibleEntities(link);
      assert.equal(organization?.name, name);
      return organization.id;
    },
    async createDatabase(path, name) {
      await findOrganization(path.organizationId);
      await create("Database", name, repo && roomsPath.databaseId);
      const tile = databases().getByRole("link", { name, exact: true }).last();
      await tile.waitFor();
      const [database] = await visibleEntities(tile);
      assert.ok(database);
      return database.id;
    },
    async createTable(path, name) {
      await findDatabase(path);
      const first = await tables().getByRole("link").count() === 0;
      await create("Table", name, repo && first ? roomsPath.tableId : undefined);
      await grid().waitFor();
      const [table] = await visibleEntities(tables().locator('a[aria-current="page"]'));
      assert.equal(table?.name, name);
      return table.id;
    },
    async addRecord(path, name) {
      if (!(await review().isVisible())) return addRecord(path, name);
      // Add the intervening Room in a second tab while the review stays open.
      assert.ok(context);
      const reviewPage = page;
      page = await context.newPage();
      try {
        return await addRecord(path, name);
      } finally {
        await page.close();
        page = reviewPage;
      }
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
      return visibleEntities(tables().getByRole("link"));
    },
    async openTable(path) {
      if (page.url().endsWith(tablePath(path))) return observeTable(path);
      if (page.url().endsWith(databasePath(path)) || page.url().includes(databasePath(path) + "/tables/")) {
        const link = tables().locator(`a[href="${tablePath(path)}"]`);
        if (await link.count() === 1) await link.click();
        else await go(tablePath(path));
      } else {
        await go(tablePath(path));
      }
      return observeTable(path);
    },
    restart: () => reopen(),
    async close() {
      try {
        await stopHost();
      } finally {
        try {
          if (browserServer) {
            try {
              await within(browserServer.close(), 4_000, "closing Chromium");
            } catch (error) {
              await within(browserServer.kill(), 2_000, "reaping Chromium");
              throw error;
            }
          }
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
