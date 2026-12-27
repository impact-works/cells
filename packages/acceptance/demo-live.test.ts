import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { rm, rmdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { chromium } from "playwright";

test("Matt publishes Rooms, corrects a Name in place and adds a fourth Room", { timeout: 840_000 }, async (t) => {
  const env = { ...process.env, CELLS_DEMO_TEST_ID: randomUUID() };
  const cwd = new URL("../../", import.meta.url);
  const args = ["--import", "tsx", "scripts/demo.ts"];
  const invoke = (...more: string[]) => promisify(execFile)(process.execPath, [...args, ...more], { cwd, env, timeout: 70_000 });
  const demo = spawn(process.execPath, args, { cwd, env, stdio: ["ignore", "pipe", "inherit"] });
  const exited = once(demo, "exit");
  t.after(async () => {
    if (demo.kill("SIGTERM")) await exited;
    await invoke("reset");
    const dir = join(homedir(), ".cells", `cells-demo-test-${env.CELLS_DEMO_TEST_ID}`);
    await rm(join(dir, "running.sqlite"));
    await rmdir(dir);
  });
  let link: string | undefined;
  for await (const line of createInterface({ input: demo.stdout })) {
    link = line.match(/http:\/\/127\.0\.0\.1:4174\/organizations\/\S+/)?.[0];
    if (link) break;
  }
  assert.ok(link, "The launcher should print the direct Rooms link");
  await assert.rejects(invoke(), /already running/);

  const browser = await chromium.launch({ executablePath: process.env.CELLS_CHROMIUM_EXECUTABLE });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(link);
  await page.getByRole("cell", { name: "Gallery" }).waitFor();
  const names = ["Metal studio", "Wood studio", "Gallery"];
  assert.deepEqual(await page.locator("td[data-field-id]").allTextContents(), names);
  await assert.rejects(invoke("yaml"), /No public Rooms/);
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Publish", exact: true }).click();
  const published = page.getByText("Published", { exact: true });
  await published.waitFor();
  const first = (await invoke("yaml")).stdout;
  const entries = (text: string) => text.trimEnd().split(/\n(?=- id: )/);
  assert.equal(entries(first).length, 3);
  for (const name of names) assert.ok(first.includes(`name: "${name}"`));

  async function waitForYaml(matches: (output: string) => boolean) {
    const deadline = Date.now() + 30_000;
    let output = (await invoke("yaml")).stdout;
    while (!matches(output) && Date.now() < deadline) {
      await delay(250);
      output = (await invoke("yaml")).stdout;
    }
    await published.waitFor();
    return output;
  }

  await page.getByRole("cell", { name: "Metal studio", exact: true }).dblclick();
  const draft = page.getByRole("textbox", { name: "Record name" });
  await draft.fill("Metal workshop");
  await draft.press("Enter");
  await page.getByRole("cell", { name: "Metal workshop", exact: true }).waitFor();
  const corrected = await waitForYaml((output) => output.includes('name: "Metal workshop"'));
  assert.equal(corrected, first.replace('name: "Metal studio"', 'name: "Metal workshop"'));

  await page.getByRole("button", { name: "Add record" }).click();
  await draft.fill("Pottery studio");
  await draft.press("Enter");
  await page.getByRole("cell", { name: "Pottery studio" }).waitFor();
  // The fourth Room can appear blank before its first edit reaches the public repo.
  const updated = entries(await waitForYaml((output) => output.includes('name: "Pottery studio"')));
  assert.equal(updated.length, 4);
  for (const entry of entries(corrected)) assert.ok(updated.includes(entry));
  assert.ok(updated.some(entry => entry.endsWith('name: "Pottery studio"')));
});
