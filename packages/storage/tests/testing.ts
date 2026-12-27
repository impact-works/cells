import { randomUUID } from "node:crypto";
import { join } from "node:path";
import type { TestContext } from "node:test";
import { organizationStream } from "@cells/application";
import { testDirectory } from "../../../scripts/test-resources.js";
import { atprotoConfigFromEnv } from "@cells/storage/atproto";

export function atprotoTestConfig() {
  const config = atprotoConfigFromEnv();
  if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(config.pds).hostname)) {
    throw new Error("AT Protocol tests require a disposable loopback PDS");
  }
  return { ...config, collection: `com.example.run${randomUUID().replaceAll("-", "")}.event` };
}

export async function sqliteFile(t: TestContext) {
  return join(await testDirectory(t, "cells-store-"), "cells.sqlite");
}

export const wildflowerId = "8e45e017-6811-4e93-90c6-29dc44b0424b";
export const created = {
  type: "OrganizationCreated",
  data: { id: wildflowerId, name: "Wildflower", accountId: "colleen" },
} as const;
export const database = {
  type: "DatabaseCreated",
  data: { id: "8e45e017-6811-4e93-90c6-29dc44b0424c", organizationId: wildflowerId, name: "Wildflower Ski Days", accountId: "colleen" },
} as const;

export const orgStream = organizationStream(wildflowerId);
