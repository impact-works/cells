import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

export const loopback = "127.0.0.1";
export type ReportFailure = (transport: "HTTP", operation: string, error: unknown) => void;
export type Frontend = { index: Buffer; assets: ReadonlyMap<string, { type: string; bytes: Buffer }> };

export class InvalidRequest extends Error {}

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

export function json(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}

export async function postJson(request: IncomingMessage, response: ServerResponse, run: (body: unknown) => Promise<unknown>, origin = `http://${request.headers.host}`) {
  if (request.method !== "POST") return json(response, 405, { error: "Method not allowed" });
  if (request.headers.origin !== origin) return json(response, 403, { error: "Request forbidden" });
  if (request.headers["content-type"]?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
    return json(response, 400, { error: "Invalid request" });
  }
  try {
    return json(response, 200, await run(await jsonBody(request)));
  } catch (error) {
    if (error instanceof InvalidRequest) return json(response, 400, { error: "Invalid request" });
    throw error;
  }
}

export function createRequestHandler(
  { index, assets }: Frontend,
  route: (request: IncomingMessage, response: ServerResponse) => Promise<boolean>,
  page: (pathname: string) => boolean,
) {
  return async (request: IncomingMessage, response: ServerResponse) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Content-Security-Policy", "default-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    if (await route(request, response)) return;
    if (request.method === "GET") {
      const pathname = request.url?.split("?")[0] ?? "";
      const asset = assets.get(pathname);
      if (asset) {
        response.writeHead(200, { "Content-Type": asset.type });
        return response.end(asset.bytes);
      }
      if (page(pathname)) {
        response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        return response.end(index);
      }
    }
    return json(response, 404, { error: "Unavailable" });
  };
}

export function loopbackServer(handle: ReturnType<typeof createRequestHandler>) {
  return createServer({ requestTimeout: 15_000 }, (request, response) => {
    const port = request.socket.localPort;
    const host = request.headers.host;
    if (host !== `${loopback}:${port}` && host !== `localhost:${port}`) {
      return json(response, 403, { error: "Request forbidden" });
    }
    return handle(request, response);
  });
}
