import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { commandSchema, ConflictingId, PublicationChanged, publishViewSchema, querySchema, Unavailable, type Cells } from "@cells/application";
import { reportFailure } from "./diagnostics.js";

export const loopback = "127.0.0.1";

type Frontend = { index: Buffer; assets: ReadonlyMap<string, { type: string; bytes: Buffer }> };

class InvalidRequest extends Error {}

async function handleRequest(cells: Cells, path: "/api/query" | "/api/execute", body: unknown) {
  if (path === "/api/query") {
    const query = querySchema.safeParse(body);
    if (query.success) return cells.query(query.data);
  } else {
    const publish = publishViewSchema.safeParse(body);
    if (publish.success) return cells.publishView(publish.data);
    const command = commandSchema.safeParse(body);
    if (command.success) return cells.execute(command.data);
  }
  throw new InvalidRequest();
}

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

export function createHttpServer(cells: Cells, { index, assets }: Frontend) {
  const server = createServer({ requestTimeout: 15_000 }, async (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Content-Security-Policy", "default-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    const bound = server.address();
    const host = request.headers.host;
    if (!bound || typeof bound === "string" || (host !== `${loopback}:${bound.port}` && host !== `localhost:${bound.port}`)) {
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
        const result = await handleRequest(cells, path, await jsonBody(request));
        return json(response, 200, result);
      } catch (error) {
        if (error instanceof InvalidRequest) return json(response, 400, { error: "Invalid request" });
        if (error instanceof Unavailable) return json(response, 404, { error: "Unavailable" });
        if (error instanceof ConflictingId) return json(response, 409, { error: "Conflicting ID" });
        if (error instanceof PublicationChanged) return json(response, 412, { error: error.message });
        reportFailure("HTTP", path === "/api/execute" ? "execute" : "query", error);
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
  return server;
}
