import { pds, webOrigin, operatorHandle } from "./local.js";
import { constants } from "node:fs";
import { mkdir, lstat, open, realpath } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve, sep } from "node:path";
import { createIdentity, type IdentityOptions } from "@cells/application";
import { installationLock, openSQLiteJoinStore } from "@cells/storage/sqlite";
import { StartupError } from "./http.js";
import { submitToLocalInbox } from "./identity.js";
import { organizations } from "./organizations.js";

export const defaultDirectory = join(homedir(), ".cells", "development");

export function cellsOrigin(configured = process.env.CELLS_ORIGIN) {
  if (configured === undefined || configured === webOrigin) return webOrigin;
  const url = URL.parse(configured);
  if (!url || url.protocol !== "https:" || url.origin !== configured) {
    throw new StartupError("CELLS_ORIGIN must be an HTTPS origin without a path or trailing slash.");
  }
  return configured;
}

async function operator() {
  if (process.env.CELLS_SYSTEM_OPERATOR_DID) return process.env.CELLS_SYSTEM_OPERATOR_DID;
  const response = await fetch(`${pds}/xrpc/com.atproto.identity.resolveHandle?handle=${operatorHandle}`,
    { redirect: "error", signal: AbortSignal.timeout(5000) }).catch(() => undefined);
  const did = response?.ok && (await response.json()).did;
  if (!/^did:plc:[a-z2-7]{24}$/.test(did)) throw new StartupError("Start local services with docker compose up -d --wait.");
  return did as string;
}

export async function lockDirectory(path: string) {
  await mkdir(path, { recursive: true, mode: 0o700 });
  const info = await lstat(path);
  const root = await realpath(path);
  const project = await realpath(resolve(import.meta.dirname, "../../.."));
  if (!info.isDirectory() || info.uid !== process.getuid?.() || (info.mode & 0o077) ||
      root === project || root.startsWith(project + sep)) throw new StartupError("Use a private Cells data directory outside the project.");
  const lock = await installationLock(join(root, "writer.sqlite")).catch(error => {
    if (error.code === "SQLITE_BUSY") throw new StartupError("Cells is already running. Stop it before opening this installation.");
    throw error;
  });
  return { root, ...lock };
}

export async function installation(submit: IdentityOptions["submit"] = submitToLocalInbox) {
  const origin = cellsOrigin();
  const resources = new AsyncDisposableStack();
  try {
    const { root } = resources.use(await lockDirectory(process.env.CELLS_DATA_DIR ?? defaultDirectory));
    const file = join(root, "join.sqlite");
    {
      await using handle = await open(file, constants.O_CREAT | constants.O_RDWR | constants.O_NOFOLLOW | constants.O_NONBLOCK, 0o600);
      const info = await handle.stat();
      if ((info.mode & 0o077) || !info.isFile() || info.uid !== process.getuid?.()) {
        throw new StartupError("join.sqlite must be a private SQLite file");
      }
    }
    const operatorDid = await operator();
    const store = await openSQLiteJoinStore(file);
    resources.defer(store.close);
    const identity = createIdentity({ store, operatorDid, now: () => new Date(), origin: () => origin, emails: store.emails, submit });
    const workspace = resources.use(await organizations(file + ".organizations", undefined, origin));
    return { identity, workspace, operatorDid, root, origin, [Symbol.asyncDispose]: () => resources.disposeAsync() };
  } catch (error) {
    await resources.disposeAsync();
    throw error;
  }
}
