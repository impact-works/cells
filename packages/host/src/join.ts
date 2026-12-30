import { once } from "node:events";
import { open } from "node:fs/promises";
import { constants } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { createIdentity, type Identity, type AccountCells } from "@cells/application";
import { createJoinHttpServer, loopback, type Frontend, type JoinAccounts } from "@cells/http";
import { createInvitationMcpServer } from "@cells/mcp";
import { openSQLiteJoinStore } from "@cells/storage/sqlite";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { frontendDirectory, loadFrontend, privateStoreLocation, StartupError } from "./http.js";
import { createJoinAccounts, submitToLocalInbox } from "./identity.js";
import { createExistingOAuth } from "./identity-oauth.js";
import { createJoinSessions } from "./join-sessions.js";
import { signedInCells } from "./signed-in-cells.js";
import { organizations } from "./organizations.js";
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
  const server = createInvitationMcpServer(identity, connection, reportFailure, cells);
  server.server.onclose = connection.close;
  server.server.onerror = (error) => reportFailure("MCP", "transport", error);
  return server;
}

async function privateJoinFile(file: string) {
  const location = await privateStoreLocation(file, await frontendDirectory(), "Join SQLite file");
  const handle = await open(location, constants.O_CREAT | constants.O_RDWR | constants.O_NOFOLLOW | constants.O_NONBLOCK, 0o600);
  try {
    const info = await handle.stat();
    if ((info.mode & 0o077) !== 0 || !info.isFile()) {
      throw new StartupError("CELLS_JOIN_DB must be a private SQLite file");
    }
  } finally {
    await handle.close();
  }
  return location;
}

export async function runJoin(file: string, administratorDid: string, webOnly = false) {
  await using provider = process.env.CELLS_JOIN_OAUTH === "1"
    ? createExistingOAuth(`http://${loopback}:4175/api/identity/callback`)
    : undefined;
  const store = await openSQLiteJoinStore(await privateJoinFile(file));
  try {
    const now = () => new Date();
    const origin = () => `http://${loopback}:4175`;
    const identity = createIdentity({ store, administratorDid, now, origin, emails: store.emails, submit: submitToLocalInbox });
    const accounts = createJoinAccounts(identity, { now, oauth: provider?.oauth });
    const sessions = createJoinSessions(accounts.verifyConnection, now);
    await using workspace = process.env.CELLS_ORGANIZATIONS === "1" ? await organizations(file + ".organizations") : undefined;
    const cells = workspace && signedInCells(workspace, origin, provider &&
      (() => createExistingOAuth(`http://${loopback}:4175/api/group/callback`, true)));
    const web = await listenJoinWeb(sessions, accounts, 4175, undefined, cells);
    try {
      const server = openJoinConnection(identity, sessions, origin, cells);
      const closed = Promise.withResolvers<void>();
      const onClose = server.server.onclose;
      server.server.onclose = () => { onClose?.(); closed.resolve(); };
      process.stdin.once("end", closed.resolve);
      process.once("SIGINT", closed.resolve);
      process.once("SIGTERM", closed.resolve);
      try {
        if (!webOnly) await server.connect(new StdioServerTransport());
        await closed.promise;
      } finally {
        process.stdin.removeListener("end", closed.resolve);
        process.removeListener("SIGINT", closed.resolve);
        process.removeListener("SIGTERM", closed.resolve);
        await server.close();
      }
    } finally {
      await web.close();
    }
  } finally {
    await store.close();
  }
}

if (import.meta.main ?? import.meta.filename === resolve(process.argv[1] ?? "")) {
  const { CELLS_JOIN_DB: file, CELLS_SYSTEM_ADMIN_DID: did } = process.env;
  if (!file || !isAbsolute(file) || !did) {
    console.error("Set CELLS_JOIN_DB to an absolute private SQLite path and CELLS_SYSTEM_ADMIN_DID to the configured administrator DID.");
    process.exitCode = 1;
  } else {
    try {
      await runJoin(file, did);
    } catch (error) {
      if (error instanceof StartupError) console.error(error.message);
      else reportFailure("MCP", "startup", error);
      process.exitCode = 1;
    }
  }
}
