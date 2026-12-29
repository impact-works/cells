import { once } from "node:events";
import { readFile, readdir, realpath } from "node:fs/promises";
import { basename, dirname, extname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { reportFailure } from "./diagnostics.js";
import { createHttpServer, loopback, type Frontend } from "@cells/http";
import { openLocalCells } from "./index.js";

const types: Record<string, string> = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".woff": "font/woff",
};

export class StartupError extends Error {}

export async function runHttp(file: string, portValue: string, open: (location: string) => ReturnType<typeof openLocalCells>, path = "") {
  const port = Number(portValue);
  if (!/^\d+$/.test(portValue) || !Number.isInteger(port) || port > 65535) {
    throw new StartupError("Expected a port from 0 to 65535.");
  }

  const dist = await frontendDirectory();
  if (process.env.CELLS_STORAGE === "atproto") {
    return serve(port, dist, () => open(file));
  }

  const groupHost = process.env.CELLS_STORAGE === "group-host";
  const location = await privateStoreLocation(file, dist, groupHost ? "Group Host configuration" : "SQLite file");
  return serve(port, dist, () => open(groupHost ? file : location), path);
}

export async function frontendDirectory() {
  return realpath(dirname(fileURLToPath(import.meta.resolve("@cells/ui/index.html"))))
    .catch(() => { throw new StartupError("Build the UI with npm run build before starting Cells."); });
}

export async function privateStoreLocation(file: string, dist: string, fileType: string) {
  const storePath = resolve(file);
  const location = await realpath(storePath).catch(async (error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
    return resolve(await realpath(dirname(storePath)), basename(storePath));
  });
  const fromDist = relative(dist, location);
  if (!isAbsolute(fromDist) && fromDist !== ".." && !fromDist.startsWith(`..${sep}`)) {
    throw new StartupError(`Keep the ${fileType} outside the built UI directory.`);
  }
  return location;
}

export async function loadFrontend(dist: string): Promise<Frontend> {
  const index = await readFile(resolve(dist, "index.html"));
  const assets = new Map<string, { type: string; bytes: Buffer }>();
  for (const entry of await readdir(resolve(dist, "assets"), { withFileTypes: true })) {
    const type = types[extname(entry.name)];
    if (entry.isFile() && type) {
      assets.set("/assets/" + entry.name, { type, bytes: await readFile(resolve(dist, "assets", entry.name)) });
    }
  }
  return { index, assets };
}

async function serve(port: number, dist: string, open: () => ReturnType<typeof openLocalCells>, path = "") {
  const frontend = await loadFrontend(dist);
  const cells = await open();

  const server = createHttpServer(cells, frontend, reportFailure);
  let forceClose: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    if (forceClose) return;
    server.close();
    forceClose = setTimeout(() => server.closeAllConnections(), 750);
  };
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  try {
    server.listen(port, loopback);
    await once(server, "listening");
    const bound = server.address();
    if (!bound || typeof bound === "string") throw new StartupError("Expected a loopback address.");
    console.log(`Cells is listening at http://${loopback}:${bound.port}${path}`);
    await once(server, "close");
  } finally {
    clearTimeout(forceClose);
    process.removeListener("SIGTERM", stop);
    process.removeListener("SIGINT", stop);
    await cells.close();
  }
}

if (import.meta.main ?? import.meta.filename === resolve(process.argv[1] ?? "")) {
  const [file = "cells.sqlite", accountId = "clara", portValue = "4173"] = process.argv.slice(2);
  try {
    await runHttp(file, portValue, (location) => openLocalCells(location, accountId));
  } catch (error) {
    if (error instanceof StartupError) console.error(error.message);
    else reportFailure("HTTP", "startup", error);
    process.exitCode = 1;
  }
}
