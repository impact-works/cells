import { once } from "node:events";
import { resolve } from "node:path";
import { type Identity, type AccountCells } from "@cells/application";
import { createJoinHttpServer, loopback, type Frontend, type JoinAccounts } from "@cells/http";
import { createSystemInvitationMcpServer } from "@cells/mcp";
import { installation, webOrigin } from "./installation.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { frontendDirectory, loadFrontend, StartupError } from "./http.js";
import { createJoinAccounts } from "./identity.js";
import { createExistingOAuth } from "./identity-oauth.js";
import { createJoinSessions } from "./join-sessions.js";
import { signedInCells } from "./signed-in-cells.js";
import { reportFailure } from "./diagnostics.js";

export async function listenJoinWeb(sessions: ReturnType<typeof createJoinSessions>, accounts: JoinAccounts, port: number, frontend?: Frontend, cells?: AccountCells) {
  const server = createJoinHttpServer(sessions, accounts, frontend ?? await loadFrontend(await frontendDirectory()), reportFailure, cells);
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

export function openJoinConnection(identity: Identity, sessions: ReturnType<typeof createJoinSessions>, origin: () => string, cells?: AccountCells) {
  const connection = sessions.connection(origin);
  const server = createSystemInvitationMcpServer(identity, connection, reportFailure, cells);
  server.server.onclose = connection.close;
  server.server.onerror = (error) => reportFailure("MCP", "transport", error);
  return server;
}

async function run(dev: boolean, mcp: boolean) {
  if (!dev) await frontendDirectory();
  await using app = await installation();
  const { identity, workspace } = app;
  await using provider = process.env.CELLS_JOIN_OAUTH === "1"
    ? createExistingOAuth(`${webOrigin}/api/identity/callback`)
    : undefined;
  const now = () => new Date();
  const origin = () => webOrigin;
  const accounts = createJoinAccounts(identity, { now, oauth: provider?.oauth });
  const sessions = createJoinSessions(accounts.verifyConnection, now);
  const cells = signedInCells(workspace, origin, provider &&
    (purpose => createExistingOAuth(`${webOrigin}/api/group/callback`, purpose)));
  const web = await listenJoinWeb(sessions, accounts, dev ? 0 : Number(new URL(webOrigin).port),
    dev ? { index: Buffer.alloc(0), assets: new Map() } : undefined, cells);
  try {
    await using vite = dev ? await (await import("./development.js")).developmentServer(web.origin, !!provider) : undefined;
    const server = mcp ? openJoinConnection(identity, sessions, origin, cells) : undefined;
    const closed = Promise.withResolvers<void>();
    process.once("SIGINT", closed.resolve);
    process.once("SIGTERM", closed.resolve);
    try {
      if (server) {
        const onClose = server.server.onclose;
        server.server.onclose = () => { onClose?.(); closed.resolve(); };
        process.stdin.once("end", closed.resolve);
        await server.connect(new StdioServerTransport());
      } else console.error(`Cells is listening at ${webOrigin}${vite ? " (development)" : ""}`);
      await closed.promise;
    } finally {
      process.stdin.removeListener("end", closed.resolve);
      process.removeListener("SIGINT", closed.resolve);
      process.removeListener("SIGTERM", closed.resolve);
      await server?.close();
    }
  } finally { await web.close(); }
}

if (import.meta.main ?? import.meta.filename === resolve(process.argv[1] ?? "")) {
  const mcp = process.argv.includes("--mcp");
  try { await run(process.argv.includes("--dev"), mcp); }
  catch (error) {
    if (error instanceof StartupError) console.error(error.message);
    else reportFailure(mcp ? "MCP" : "HTTP", "startup", error);
    process.exitCode = 1;
  }
}
