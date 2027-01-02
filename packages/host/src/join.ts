import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { resolve, join } from "node:path";
import type { AccountCells } from "@cells/application";
import { createJoinHandler, createJoinHttpServer, loopback, type Frontend, type JoinAccounts } from "@cells/http";
import { createConnector, type ConnectorOptions } from "./connector.js";
import { webPort } from "./local.js";
import { installation } from "./installation.js";
import { frontendDirectory, loadFrontend, StartupError } from "./http.js";
import { createJoinAccounts } from "./identity.js";
import { createExistingOAuth, oauthDocuments } from "./identity-oauth.js";
import { createJoinSessions } from "./join-sessions.js";
import { signedInCells } from "./signed-in-cells.js";
import { reportFailure } from "./diagnostics.js";

async function listen(server: Server, port: number) {
  server.listen(port, loopback);
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Expected a loopback address");
  return {
    origin: `http://${loopback}:${address.port}`,
    close() {
      return new Promise<void>((done, reject) => {
        server.close((error) => error ? reject(error) : done());
        server.closeAllConnections();
      });
    },
  };
}

export async function listenJoinWeb(sessions: ReturnType<typeof createJoinSessions>, accounts: JoinAccounts, port: number, frontend?: Frontend, cells?: AccountCells) {
  const server = createJoinHttpServer(sessions, accounts, frontend ?? await loadFrontend(await frontendDirectory()), reportFailure, cells);
  return listen(server, port);
}

type Options = ConnectorOptions & {
  port: number;
  origin?: string;
  accounts?: ReturnType<typeof createJoinAccounts>;
  frontend?: Frontend;
  dev?: boolean;
};

export async function listenCells(options: Options) {
  const { port, dev, identity, cells, accounts = createJoinAccounts(identity) } = options;
  const resources = new AsyncDisposableStack();
  try {
    const server = createServer({ requestTimeout: 15_000 });
    const vite = dev ? resources.use(await (await import("./development.js")).developmentServer(server, options.origin)) : undefined;
    const frontend = options.frontend ?? (vite ? { index: Buffer.alloc(0), assets: new Map() } : await loadFrontend(await frontendDirectory()));
    const listener = await listen(server, port);
    resources.defer(listener.close);
    const origin = options.origin ?? listener.origin;
    const host = new URL(origin).host;
    const documents = oauthDocuments(origin);
    const connector = resources.use(createConnector(origin, options));
    const now = () => new Date(options.now?.() ?? Date.now());
    const sessions = createJoinSessions(accounts.verifyConnection, now, connector.access, identity);
    const web = createJoinHandler(sessions, accounts, frontend, reportFailure, cells, origin);
    server.on("request", (request, response) => {
      if (request.headers.host !== host) return response.writeHead(403).end();
      const path = request.url?.split("?")[0] ?? "";
      // Dispatch before parsing bodies. MCP uses the SDK's own JSON and form parsers.
      if (connector.handles(path)) return connector.handle(request, response);
      const document = documents.get(path);
      if (document && request.method === "GET") {
        return response.writeHead(200, { "Content-Type": "application/json" }).end(document);
      }
      if (vite && (!path.startsWith("/api/") || path.startsWith("/api/views/"))) {
        return vite.middlewares(request, response);
      }
      return web(request, response);
    });
    const close = () => resources.disposeAsync();
    return { origin, listenerOrigin: listener.origin, access: connector.access, close, [Symbol.asyncDispose]: close };
  } catch (error) {
    await resources.disposeAsync();
    throw error;
  }
}

async function run(dev: boolean) {
  if (!dev) await frontendDirectory();
  await using app = await installation();
  const { identity, workspace, origin } = app;
  await using provider = createExistingOAuth(`${origin}/api/identity/callback`);
  const accounts = createJoinAccounts(identity, { oauth: provider.oauth });
  const cells = signedInCells(workspace, () => origin, group => createExistingOAuth(`${origin}/api/group/callback`, { group }), accounts.verifyConnection);
  await using server = await listenCells({ port: webPort, origin, dev, identity, accounts, cells, file: join(app.root, "join.sqlite") });
  console.error(`Cells is listening at ${server.origin}${dev ? " (development)" : ""}\nMCP at ${server.origin}/mcp`);
  const closed = Promise.withResolvers<void>();
  process.once("SIGINT", closed.resolve);
  process.once("SIGTERM", closed.resolve);
  try { await closed.promise; }
  finally {
    process.removeListener("SIGINT", closed.resolve);
    process.removeListener("SIGTERM", closed.resolve);
  }
}

if (import.meta.main ?? import.meta.filename === resolve(process.argv[1] ?? "")) {
  try { await run(process.argv.includes("--dev")); }
  catch (error) {
    if (error instanceof StartupError) console.error(error.message);
    else reportFailure("HTTP", "startup", error);
    process.exitCode = 1;
  }
}
