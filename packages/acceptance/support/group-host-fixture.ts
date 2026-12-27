import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";
import { startNetwork, stopNetwork } from "../../../scripts/demo-network.js";

export async function groupHostFixture(t: TestContext): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "cells-group-host-"));
  const config = join(directory, "group-host.json");
  const project = `cells-live-${randomUUID()}`;
  const port = 42601;
  t.after(async () => {
    try {
      await stopNetwork(project, port);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
  await startNetwork(project, port, config);
  return config;
}
