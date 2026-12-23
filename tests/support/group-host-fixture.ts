import { fork } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";
import { fileURLToPath } from "node:url";

export async function groupHostFixture(t: TestContext): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "cells-group-host-"));
  const fixture = fork(fileURLToPath(new URL("../../scripts/group-host-local.mjs", import.meta.url)), [
    join(directory, "fixture with spaces:loopback"),
  ], { execArgv: ["--import", import.meta.resolve("tsx")], stdio: ["ignore", "ignore", "inherit", "ipc"] });
  const exited = once(fixture, "exit");
  t.after(async () => {
    if (fixture.connected) fixture.disconnect();
    await exited;
    await rm(directory, { recursive: true, force: true });
  });
  const ready = once(fixture, "message", { signal: AbortSignal.timeout(90_000) });
  const [configPath] = await Promise.race([ready, exited.then(() => { throw new Error("Disposable Group Host setup failed"); })]);
  if (typeof configPath !== "string") throw new Error("Expected a local Group Host config path");
  return configPath;
}
