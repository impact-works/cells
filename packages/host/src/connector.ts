import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Identity, AccountCells } from "@cells/application";
import { createSystemInvitationMcpServer } from "@cells/mcp";
import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import { assistantAccess } from "./assistant-access.js";
import { reportFailure } from "./diagnostics.js";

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

export type ConnectorOptions = Omit<Parameters<typeof assistantAccess>[0], "file" | "origin"> & {
  file?: string; identity: Identity; cells?: AccountCells;
};

const paths = new Set([
  "/mcp", "/authorize", "/token", "/revoke",
  "/.well-known/oauth-authorization-server", "/.well-known/oauth-protected-resource/mcp",
]);

export function createConnector(origin: string, { identity, cells, file = ":memory:", clients, now }: ConnectorOptions) {
  const app = createMcpExpressApp({ allowedHosts: [new URL(origin).hostname] });
  app.disable("x-powered-by");
  const access = assistantAccess({ origin, file, clients, now });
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
    if (headers.origin !== undefined && headers.origin !== origin) {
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
  return {
    access,
    handles: (path: string) => paths.has(path),
    handle: app,
    async [Symbol.asyncDispose]() {
      try { await transport.close(); }
      finally { access.close(); }
    },
  };
}
