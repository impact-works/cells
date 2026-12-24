import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { on, once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Unavailable } from "@cells/application";
import { requests, unavailable } from "./requests.js";
import { openCells, openCellsOnStore } from "@cells/local";
import { openMemoryStore } from "../../packages/local/src/memory.js";
import { atprotoTestConfig } from "./atproto.js";
import type { Reply, Request } from "./child.js";
import { fixtureOptions, organization, type PublicRepoFixture } from "./public-repo.js";
import type { Driver, TestAccount } from "./world.js";

type Host = Awaited<ReturnType<typeof openCells>>;

function startChild(storage: "file" | "atproto", accountId: string, file: string | undefined, collection: string | undefined, publicRepo?: PublicRepoFixture): Host {
  const env = { ...process.env };
  if (collection) env.CELLS_ATPROTO_COLLECTION = collection;
  if (accountId === organization.accountId) Object.assign(env, publicRepo?.env);
  const child = fork(fileURLToPath(new URL("./child.ts", import.meta.url)), [storage, accountId, file ?? ""], {
    env,
    execArgv: ["--import", "tsx"],
  });
  const replies = on(child, "message", { close: ["exit", "disconnect"] });
  const exited = once(child, "exit");
  async function request(message: Request) {
    child.send(message);
    const { value, done } = await replies.next();
    if (done) throw new Error("The Cells child process exited before replying");
    const [reply] = value as [Reply];
    if ("result" in reply) return reply.result;
    if (reply.error === "unavailable") throw new Unavailable();
    throw new Error("Child request failed");
  }
  return {
    async execute(command) {
      const result = await request({ execute: command });
      assert.ok("id" in result);
      return result;
    },
    async publishView(publish) {
      const result = await request({ publish });
      assert.ok("type" in result && (result.type === "ViewMadePublic" || result.type === "ReviewRequired"));
      return result;
    },
    async query(query) {
      const result = await request({ query });
      assert.ok("type" in result && result.type !== "ViewMadePublic" && result.type !== "ReviewRequired");
      return result;
    },
    async close() {
      if (child.connected) child.disconnect();
      const [code] = await exited;
      assert.equal(code, 0);
    },
  };
}

export async function directDriver(storage?: "file" | "atproto", publicRepo?: PublicRepoFixture): Promise<Driver> {
  const directory = storage === "file" ? await mkdtemp(join(tmpdir(), "cells-direct-")) : undefined;
  const file = directory && join(directory, "cells.sqlite");
  let accountId: TestAccount = "colleen";
  const memory = storage === undefined ? openMemoryStore() : undefined;
  const atproto = storage === "atproto" ? atprotoTestConfig() : undefined;
  const open = async (): Promise<Host> => {
    const options = fixtureOptions(accountId, publicRepo);
    if (memory) return openCellsOnStore({ ...memory, async close() {} }, options);
    return atproto ? openCells({ accountId, atproto }) : openCells({ file, ...options });
  };
  let host: Host | undefined;
  try {
    host = await open();
  } catch (error) {
    if (directory) await rm(directory, { recursive: true, force: true });
    throw error;
  }

  async function stop() {
    await host?.close();
    host = undefined;
  }

  return {
    ...requests((command) => host!.execute(command), (query) => host!.query(query), publicRepo),
    publishView: (command) => host!.publishView(command).catch(unavailable),
    async cancelPublication() {
      // The direct client dismisses the preview without submitting a command.
    },
    stop,
    async useAccount(newAccount) {
      await stop();
      accountId = newAccount;
      host = await open();
    },
    async restart() {
      await stop();
      host = storage ? startChild(storage, accountId, file, atproto?.collection, publicRepo) : await open();
    },
    async close() {
      try {
        await stop();
      } finally {
        if (directory) await rm(directory, { recursive: true, force: true });
      }
    },
  };
}
