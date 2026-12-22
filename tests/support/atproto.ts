import { randomUUID } from "node:crypto";
import { atprotoConfigFromEnv } from "../../packages/local/src/atproto.js";

export function atprotoTestConfig() {
  const config = atprotoConfigFromEnv();
  if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(config.pds).hostname)) {
    throw new Error("AT Protocol tests require a disposable loopback PDS");
  }
  return { ...config, collection: `com.example.run${randomUUID().replaceAll("-", "")}.event` };
}
