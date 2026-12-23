import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { exclusive, freshDemo } from "../scripts/demo-state.js";

test("a second demo cannot rotate the grant until the first exits", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "rooms-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await exclusive(dir, async () => {
    await assert.rejects(exclusive(dir, async () => assert.fail("entered twice")), /already running/);
  });
  await exclusive(dir, async () => {});
});

test("an interrupted start releases the demo for reset or another launch", { timeout: 10_000 }, async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "rooms-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", `
    import { exclusive } from "./scripts/demo-state.ts";
    await exclusive(process.argv[1], async () => {
      console.log("ready");
      await new Promise(resolve => setTimeout(resolve, 15000));
    });
  `, dir], { stdio: ["ignore", "pipe", "inherit"] });
  const exited = once(child, "exit");
  t.after(() => { child.kill(); });
  await Promise.race([once(child.stdout, "data"), exited.then(() => assert.fail("launcher exited early"))]);
  child.kill("SIGINT");
  await exited;
  await exclusive(dir, async () => {});
});

test("only a completely empty demo can be seeded", () => {
  assert.equal(freshDemo("", undefined), true);
  assert.equal(freshDemo("host\npds", "host\npds"), false);
  for (const [actual, saved] of [["host", undefined], ["", "host"], ["other", "host"]] as const) {
    assert.throws(() => freshDemo(actual, saved), /demo:reset/);
  }
});
