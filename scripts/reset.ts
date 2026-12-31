import { execFileSync } from "node:child_process";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { defaultDirectory, lockDirectory } from "../packages/host/src/installation.js";

if (process.env.CELLS_DATA_DIR || process.env.COMPOSE_PROJECT_NAME || process.env.COMPOSE_FILE) {
  throw new Error("Reset only supports the default development installation.");
}
await using lock = await lockDirectory(defaultDirectory);
execFileSync("docker", ["compose", "-p", "cells-development", "-f", "compose.yaml", "down", "--volumes"], { stdio: "inherit" });
for (const name of ["join.sqlite", "join.sqlite-wal", "join.sqlite-shm", "join.sqlite-journal", "join.sqlite.organizations", "seed.json"]) {
  await rm(join(lock.root, name), { force: true, recursive: name === "join.sqlite.organizations" });
}
