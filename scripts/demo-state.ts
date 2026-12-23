import { join } from "node:path";

export const recovery = "Stop Cells and run npm run demo:reset to discard this demo's data and credentials.";

export function freshDemo(actual: string, saved?: string) {
  if (!actual && saved === undefined) return true;
  if (actual && actual === saved) return false;
  throw new Error(`The demo network has changed. ${recovery}`);
}

// The OS releases the lock when the process exits, even if setup is interrupted before
// the HTTP server installs signal handlers. This file stores no demo data.
export async function exclusive(dir: string, work: () => Promise<void>) {
  const { DatabaseSync } = await import("node:sqlite");
  const lock = new DatabaseSync(join(dir, "running.sqlite"));
  try {
    try {
      lock.exec("BEGIN EXCLUSIVE");
    } catch (error) {
      if ((error as { errcode?: number }).errcode === 5) { // SQLITE_BUSY
        throw new Error("Demo already running. Stop the first launcher before starting or resetting.");
      }
      throw error;
    }
    await work();
  } finally {
    lock.close();
  }
}
