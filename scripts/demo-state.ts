import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const recovery = "Stop Cells and run npm run demo:reset to discard this demo's data and credentials.";

export function freshDemo(actual: string, saved?: string) {
  if (!actual && saved === undefined) return true;
  if (actual && actual === saved) return false;
  throw new Error(`The demo network has changed. ${recovery}`);
}

// Only the launcher that created the lock may consume or replace a grant.
export async function exclusive(dir: string, work: () => Promise<void>) {
  const lock = join(dir, "running");
  try {
    writeFileSync(lock, String(process.pid), { flag: "wx", mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      throw new Error(`Demo already running. Check the process in ${lock} before removing a stale lock.`);
    }
    throw error;
  }
  const release = () => rmSync(lock, { force: true });
  process.once("exit", release);
  try {
    await work();
  } finally {
    process.off("exit", release);
    release();
  }
}
