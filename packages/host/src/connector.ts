import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { Identity, AccountCells } from "@cells/application";
import { createSystemInvitationMcpServer } from "@cells/mcp";
import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import { assistantAccess, type AssistantAccess } from "./assistant-access.js";
import { reportFailure } from "./diagnostics.js";
import { StartupError } from "./http.js";

type Request = IncomingMessage & { body?: unknown };
type Binding = { id: string; open(): McpServer };
type Session = { server: McpServer; transport: StreamableHTTPServerTransport; grant: string; touched: number };

export function mcpTransport(origin: string, authorize: (token?: string) => Binding | undefined) {
  const sessions = new Map<string, Session>();
  const reaper = setInterval(() => {
    for (const session of sessions.values()) {
      if (session.touched < Date.now() - 30 * 60_000) void session.server.close();
    }
  }, 60_000).unref();

  async function handle(request: Request, response: ServerResponse) {
    const { authorization, "mcp-session-id": id } = request.headers;
    const token = authorization?.match(/^Bearer ([\w-]+)$/i)?.[1];
    const binding = token ? authorize(token) : !authorization && request.url === "/mcp?public" && authorize();
    if (!binding) {
      response.writeHead(401, { "WWW-Authenticate": `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp"` }).end();
      return;
    }
    let session = typeof id === "string" ? sessions.get(id) : undefined;
    if (id === undefined && request.method === "POST" && isInitializeRequest(request.body)) {
      const server = binding.open();
      const sessionId = randomUUID();
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: () => sessionId });
      server.server.onclose = () => { sessions.delete(sessionId); };
      server.server.onerror = error => reportFailure("MCP", "transport", error);
      await server.connect(transport);
      session = { server, transport, grant: binding.id, touched: Date.now() };
      sessions.set(sessionId, session);
    }
    if (!session || session.grant !== binding.id) {
      response.writeHead(id ? 404 : 400).end();
      return;
    }
    session.touched = Date.now();
    await session.transport.handleRequest(request, response, request.body);
  }
  return {
    handle,
    async close() {
      clearInterval(reaper);
      await Promise.all([...sessions.values()].map(({ server }) => server.close()));
    },
  };
}

type Options = Omit<Parameters<typeof assistantAccess>[0], "file" | "origin"> & {
  file?: string; port: number; publicOrigin?: string; identity: Identity; cells?: AccountCells;
};

export async function listenConnector({ port, publicOrigin, identity, cells, file = ":memory:", ...options }: Options) {
  if (publicOrigin) {
    const url = URL.parse(publicOrigin);
    if (!url || url.protocol !== "https:" || url.origin !== publicOrigin) throw new StartupError("CELLS_MCP_ORIGIN must be an HTTPS origin without a path.");
  }
  const app = createMcpExpressApp({ allowedHosts: [publicOrigin ? new URL(publicOrigin).hostname : "127.0.0.1"] });
  app.disable("x-powered-by");
  const listener = createServer(app).listen(port, "127.0.0.1");
  await once(listener, "listening");
  const address = listener.address();
  if (!address || typeof address === "string") throw new Error("Expected a loopback address");
  const origin = publicOrigin ?? "http://127.0.0.1:" + address.port;
  const host = new URL(origin).host;
  let access: AssistantAccess;
  try { access = assistantAccess({ ...options, origin, file }); }
  catch (error) { listener.close(); throw error; }
  const transport = mcpTransport(origin, token => {
    const grant = token && access.authenticate(token);
    if (!grant) {
      if (token || !cells?.readPublic) return;
      return { id: "public", open: () => createSystemInvitationMcpServer(identity, undefined, reportFailure, cells) };
    }
    const { principal, id } = grant;
    return { id, open: () => createSystemInvitationMcpServer(identity, {
      principal: () => access.active(id) ? principal : undefined,
      connections: () => access.list(principal.id).map(item => ({ ...item, current: item.id === id })),
      disconnect: target => access.disconnect(principal.id, target),
      signOut: () => access.disconnect(principal.id, id),
    }, reportFailure, cells) };
  });
  app.use((request: Request, response: ServerResponse, next: () => void) => {
    const headers = request.headers;
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Referrer-Policy", "no-referrer");
    if (headers.host !== host || (headers.origin !== undefined && headers.origin !== origin)) {
      response.writeHead(403).end();
      return;
    }
    delete headers["x-forwarded-for"];
    delete headers.forwarded;
    next();
  });
  app.use(access.router);
  app.all("/mcp", transport.handle);
  app.use((_req: Request, res: ServerResponse) => res.writeHead(404).end());
  app.use((error: unknown, _req: Request, res: ServerResponse, _next: () => void) => {
    void _next; // Express identifies error handlers by their four parameters.
    reportFailure("MCP", "request", error);
    if (!res.headersSent) res.writeHead(error instanceof SyntaxError ? 400 : 500);
    res.end();
  });
  async function close() {
    const stopped = new Promise<void>(done => listener.close(() => done()));
    listener.closeAllConnections();
    await transport.close();
    await stopped;
    access.close();
  }
  return { access, origin, close, [Symbol.asyncDispose]: close };
}
