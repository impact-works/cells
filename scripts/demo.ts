import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { networkId, startNetwork, stopNetwork } from "./demo-network.js";
import { exclusive, freshDemo, recovery } from "./demo-state.js";
import { nclt, roomCollection, roomsPath } from "../packages/local/src/nclt.js";

const run = promisify(execFile);
const testId = process.env.CELLS_DEMO_TEST_ID;
if (testId !== undefined && !/^[a-f0-9-]{36}$/.test(testId)) throw new Error("Invalid demo test ID");
const project = testId ? `cells-demo-test-${testId}` : "cells-rooms-demo";
const port = testId ? 42602 : 42600;
const uiPort = testId ? "4174" : "4173";
const dir = join(homedir(), ".cells", project);
const config = join(dir, "group-host.json");
const metadata = join(dir, "public.json");
const origin = `http://127.0.0.1:${port}`;

async function publicDetails() {
  const data = JSON.parse(await readFile(metadata, "utf8"));
  if (data.origin !== origin || typeof data.repo !== "string" || typeof data.network !== "string") {
    throw new Error("Unexpected demo metadata");
  }
  return data;
}

async function launch() {
  const previous = existsSync(metadata) ? await publicDetails() : undefined;
  const fresh = freshDemo(await networkId(project, port), previous?.network);
  if (fresh === existsSync(config)) throw new Error(`Inconsistent demo credentials. ${recovery}`);
  console.log("Building Cells…");
  await run("npm", ["run", "build"], { timeout: 120_000 });
  if (fresh) {
    console.log("Starting Group Host and the local PDS. The first image build may take several minutes…");
    await startNetwork(project, port, config);
  }
  const grant = JSON.parse(await readFile(config, "utf8"));
  if (grant.origin !== origin || (previous && previous.repo !== grant.repo)) throw new Error("Unexpected demo grant");

  process.env.CELLS_STORAGE = "group-host";
  const { runHttp } = await import("../packages/local/src/http.js");
  const { openLocalCells } = await import("@cells/local");
  const { seedRooms } = await import("./nclt-demo.js");
  const { organizationId, databaseId, tableId } = roomsPath;
  await runHttp(config, uiPort, async (file) => {
    const cells = await openLocalCells(file, nclt.accountId);
    try {
      if (fresh) {
        await seedRooms(cells);
        const network = await networkId(project, port);
        await writeFile(metadata, JSON.stringify({ origin, repo: grant.repo, network }), { flag: "wx" });
      }
      return cells;
    } catch (error) {
      await cells.close();
      throw error;
    }
  }, `/organizations/${organizationId}/databases/${databaseId}/tables/${tableId}`);
}

async function reset() {
  await stopNetwork(project, port);
  for (const path of [metadata, config]) await rm(path, { force: true });
  console.log("Removed the local Rooms demo and its credentials.");
}

const command = process.argv[2];
try {
  if (command === "yaml") {
    const { repo } = await publicDetails();
    const { stdout } = await run(process.execPath, ["scripts/rooms-yaml.mjs", origin, repo, roomCollection]);
    process.stdout.write(stdout);
  } else {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await exclusive(dir, command === "reset" ? reset : launch);
  }
} catch (error) {
  const message = error instanceof Error ? error.message : "";
  if (command === "yaml") console.error("No public Rooms available. Start the demo and wait for Published.");
  else if (/^(Install Docker|Docker Compose|NCLT setup|Demo already|The demo network)/.test(message)) console.error(message);
  else if ((error as NodeJS.ErrnoException).code === "EADDRINUSE") console.error(`Port ${uiPort} is occupied. Stop the other server and retry.`);
  else console.error(`Could not ${command === "reset" ? "reset" : "open"} the Rooms demo. Check Docker and npm run build. ${recovery}`);
  process.exitCode = 1;
}
