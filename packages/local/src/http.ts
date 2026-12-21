import { once } from "node:events";
import { readFile, readdir, realpath } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { basename, dirname, extname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { commandSchema, ConflictingId, querySchema, Unavailable } from "@cells/application";
import { openCells } from "./index.js";

const [file = "cells.sqlite", accountId = "colleen", portValue = "4173"] = process.argv.slice(2);
const address = "127.0.0.1";
const types: Record<string, string> = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

class InvalidRequest extends Error {}

async function jsonBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > 64 * 1024) {
      request.resume();
      throw new InvalidRequest();
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new InvalidRequest();
  }
}

function json(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}

async function start() {
  const port = Number(portValue);
  if (!/^\d+$/.test(portValue) || !Number.isInteger(port) || port > 65535) {
    throw new Error("Expected a port from 0 to 65535.");
  }

  const dist = await realpath(fileURLToPath(new URL("../../ui/dist/", import.meta.url)))
    .catch(() => { throw new Error("Build the UI with npm run build before starting Cells."); });
  const storePath = resolve(file);
  const location = await realpath(storePath).catch(async (error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
    return resolve(await realpath(dirname(storePath)), basename(storePath));
  });
  const fromDist = relative(dist, location);
  if (!isAbsolute(fromDist) && fromDist !== ".." && !fromDist.startsWith(`..${sep}`)) {
    throw new Error("Keep the SQLite file outside the built UI directory.");
  }

  const index = await readFile(resolve(dist, "index.html"));
  const assets = new Map<string, { type: string; bytes: Buffer }>();
  for (const entry of await readdir(resolve(dist, "assets"), { withFileTypes: true })) {
    const type = types[extname(entry.name)];
    if (entry.isFile() && type) {
      assets.set("/assets/" + entry.name, { type, bytes: await readFile(resolve(dist, "assets", entry.name)) });
    }
  }
  const cells = await openCells({ file: location, accountId });

  const server = createServer({ requestTimeout: 15_000 }, async (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Content-Security-Policy", "default-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    const bound = server.address();
    const host = request.headers.host;
    if (!bound || typeof bound === "string" || (host !== `${address}:${bound.port}` && host !== `localhost:${bound.port}`)) {
      return json(response, 403, { error: "Request forbidden" });
    }
    const path = request.url;
    if (path === "/api/execute" || path === "/api/query") {
      if (request.method !== "POST") return json(response, 405, { error: "Method not allowed" });
      if (request.headers.origin !== `http://${host}`) return json(response, 403, { error: "Request forbidden" });
      if (request.headers["content-type"]?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
        return json(response, 400, { error: "Invalid request" });
      }
      try {
        const body = await jsonBody(request);
        if (path === "/api/execute") {
          const command = commandSchema.safeParse(body);
          if (!command.success) throw new InvalidRequest();
          return json(response, 200, await cells.execute(command.data));
        }
        const query = querySchema.safeParse(body);
        if (!query.success) throw new InvalidRequest();
        return json(response, 200, await cells.query(query.data));
      } catch (error) {
        if (error instanceof InvalidRequest) return json(response, 400, { error: "Invalid request" });
        if (error instanceof Unavailable) return json(response, 404, { error: "Unavailable" });
        if (error instanceof ConflictingId) return json(response, 409, { error: "Conflicting ID" });
        return json(response, 500, { error: "Request failed" });
      }
    }

    if (request.method === "GET") {
      const pathname = path?.split("?")[0] ?? "";
      const asset = assets.get(pathname);
      if (asset) {
        response.writeHead(200, { "Content-Type": asset.type });
        return response.end(asset.bytes);
      }
      if (pathname === "/" || pathname.startsWith("/organizations/")) {
        response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        return response.end(index);
      }
    }
    return json(response, 404, { error: "Unavailable" });
  });

  const stop = () => server.close();
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  try {
    server.listen(port, address);
    await once(server, "listening");
    const bound = server.address();
    if (!bound || typeof bound === "string") throw new Error("Expected a loopback address.");
    console.log(`Cells is listening at http://${address}:${bound.port}`);
    await once(server, "close");
  } finally {
    process.removeListener("SIGTERM", stop);
    process.removeListener("SIGINT", stop);
    await cells.close();
  }
}

try {
  await start();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Cells could not start.");
  process.exitCode = 1;
}
