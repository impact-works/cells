import { once } from "node:events";
import { readFile, readdir, realpath } from "node:fs/promises";
import { basename, dirname, extname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { reportFailure } from "./diagnostics.js";
import { createHttpServer, loopback } from "./http-server.js";
import { openCells } from "./index.js";

const [file = "cells.sqlite", accountId = "colleen", portValue = "4173"] = process.argv.slice(2);
const types: Record<string, string> = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".woff": "font/woff",
};

class StartupError extends Error {}

async function start() {
  const port = Number(portValue);
  if (!/^\d+$/.test(portValue) || !Number.isInteger(port) || port > 65535) {
    throw new StartupError("Expected a port from 0 to 65535.");
  }

  const dist = await realpath(fileURLToPath(new URL("../../ui/dist/", import.meta.url)))
    .catch(() => { throw new StartupError("Build the UI with npm run build before starting Cells."); });
  if (process.env.CELLS_STORAGE === "atproto") {
    const { atprotoConfigFromEnv } = await import("./atproto.js");
    return serve(port, dist, () => openCells({ atproto: atprotoConfigFromEnv(), accountId }));
  }

  const storePath = resolve(file);
  const location = await realpath(storePath).catch(async (error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
    return resolve(await realpath(dirname(storePath)), basename(storePath));
  });
  const fromDist = relative(dist, location);
  if (!isAbsolute(fromDist) && fromDist !== ".." && !fromDist.startsWith(`..${sep}`)) {
    throw new StartupError("Keep the SQLite file outside the built UI directory.");
  }

  return serve(port, dist, () => openCells({ file: location, accountId }));
}

async function serve(port: number, dist: string, open: () => ReturnType<typeof openCells>) {
  const index = await readFile(resolve(dist, "index.html"));
  const assets = new Map<string, { type: string; bytes: Buffer }>();
  for (const entry of await readdir(resolve(dist, "assets"), { withFileTypes: true })) {
    const type = types[extname(entry.name)];
    if (entry.isFile() && type) {
      assets.set("/assets/" + entry.name, { type, bytes: await readFile(resolve(dist, "assets", entry.name)) });
    }
  }
  const cells = await open();

  const server = createHttpServer(cells, { index, assets });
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
    console.log(`Cells is listening at http://${loopback}:${bound.port}`);
    await once(server, "close");
  } finally {
    clearTimeout(forceClose);
    process.removeListener("SIGTERM", stop);
    process.removeListener("SIGINT", stop);
    await cells.close();
  }
}

try {
  await start();
} catch (error) {
  if (error instanceof StartupError) console.error(error.message);
  else reportFailure("HTTP", "startup", error);
  process.exitCode = 1;
}
