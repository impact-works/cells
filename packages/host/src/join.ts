import { once } from "node:events";
import { resolve, join } from "node:path";
import { type AccountCells } from "@cells/application";
import { createJoinHttpServer, loopback, type Frontend, type JoinAccounts } from "@cells/http";
import { listenConnector } from "./connector.js";
import { installation, webOrigin } from "./installation.js";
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

async function run(dev: boolean) {
  if (!dev) await frontendDirectory();
  await using app = await installation();
  const { identity, workspace } = app;
  const external = process.env.CELLS_JOIN_OAUTH === "1";
  await using provider = createExistingOAuth(`${webOrigin}/api/identity/callback`, { external });
  const now = () => new Date();
  const origin = () => webOrigin;
  const accounts = createJoinAccounts(identity, { now, oauth: provider.oauth });
  const cells = signedInCells(workspace, origin, group => createExistingOAuth(`${webOrigin}/api/group/callback`, { external, group }), accounts.verifyConnection);
  await using connector = await listenConnector({
    port: 4176, publicOrigin: process.env.CELLS_MCP_ORIGIN, browser: webOrigin,
    identity, cells, file: join(app.root, "join.sqlite"),
  });
  const sessions = createJoinSessions(accounts.verifyConnection, now, connector.access, identity);
  const web = await listenJoinWeb(sessions, accounts, dev ? 0 : Number(new URL(webOrigin).port),
    dev ? { index: Buffer.alloc(0), assets: new Map() } : undefined, cells);
  try {
    await using vite = dev ? await (await import("./development.js")).developmentServer(web.origin) : undefined;
    console.error(`Cells is listening at ${webOrigin}${vite ? " (development)" : ""}\nMCP at ${connector.origin}/mcp`);
    const closed = Promise.withResolvers<void>();
    process.once("SIGINT", closed.resolve);
    process.once("SIGTERM", closed.resolve);
    try { await closed.promise; }
    finally {
      process.removeListener("SIGINT", closed.resolve);
      process.removeListener("SIGTERM", closed.resolve);
    }
  } finally { await web.close(); }
}

if (import.meta.main ?? import.meta.filename === resolve(process.argv[1] ?? "")) {
  try { await run(process.argv.includes("--dev")); }
  catch (error) {
    if (error instanceof StartupError) console.error(error.message);
    else reportFailure("HTTP", "startup", error);
    process.exitCode = 1;
  }
}
