import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";

export async function testDirectory(t: TestContext, prefix: string) {
  const directory = await mkdtemp(join(tmpdir(), prefix));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

// Scope clients and stores to one session, including tests that reopen the same file.
export async function session<T extends { close(): Promise<void> }>(opening: Promise<T>) {
  const resource = await opening;
  return Object.assign(resource, { [Symbol.asyncDispose]: () => resource.close() });
}
