import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const cwd = fileURLToPath(new URL("../", import.meta.url));
const tsx = fileURLToPath(import.meta.resolve("tsx"));
const host = join(cwd, "packages/host/src/join.ts");
const state = join(homedir(), ".cells", "cells-join-demo");
const compose = ["compose", "-f", "demo/join.compose.yaml"];
const progress = { cwd, stdio: ["ignore", process.stderr, process.stderr] };

execFileSync("npm", ["run", "build"], progress);
execFileSync("docker", [...compose, "up", "--build", "--wait", "--wait-timeout", "90"], progress);
const did = execFileSync("docker", [
  ...compose, "exec", "-T", "identity", "cat", "/tmp/cells-join-admin-did",
], { cwd, encoding: "utf8" }).trim();
if (!/^did:plc:[a-z2-7]{24}$/.test(did)) {
  throw new Error("The local identity service did not provide a valid Matt DID.");
}

mkdirSync(state, { recursive: true, mode: 0o700 });
console.log(JSON.stringify({
  mcpServers: {
    "cells-join": {
      command: process.execPath,
      args: ["--import", tsx, host],
      env: {
        CELLS_JOIN_DB: join(state, "join.sqlite"),
        CELLS_SYSTEM_ADMIN_DID: did,
      },
    },
  },
}, null, 2));
