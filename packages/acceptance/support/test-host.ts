import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import type { TestAccount } from "./world.js";

export async function within<T>(work: Promise<T>, milliseconds: number, action: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([work, new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error(`Timed out ${action}`)), milliseconds);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

export async function startHost(file: string, account: TestAccount, port: string, repo?: {env: Record<string, string>}, token?: string) {
  const entry = "./publishing-host.ts";
  const launcher = fileURLToPath(import.meta.resolve(entry));
  const child = spawn(process.execPath, ["--import", "tsx", launcher, file, account, port], {
    env: { ...process.env, CELLS_STORAGE: "sqlite", ...repo?.env, CELLS_TEST_BEARER: token },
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
