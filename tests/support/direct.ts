import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { on, once } from "node:events";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createCells, Unavailable, type Command, type Query, type ReadModel } from "@cells/application";
import { openCells } from "@cells/local";
import { atprotoConfigFromEnv } from "../../packages/local/src/atproto.js";
import { openMemoryStore } from "../../packages/local/src/memory.js";
import type { Reply, Request } from "./child.js";
import type { PrivateTableDriver, TestAccount } from "./world.js";

type Host = Awaited<ReturnType<typeof openCells>>;

function startChild(storage: "file" | "atproto", accountId: string, file: string | undefined, collection: string | undefined): Host {
  const child = fork(fileURLToPath(new URL("./child.ts", import.meta.url)), [storage, accountId, file ?? ""], {
    env: collection ? { ...process.env, CELLS_ATPROTO_COLLECTION: collection } : process.env,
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
    async query(query) {
      const result = await request({ query });
      assert.ok("type" in result);
      return result;
    },
    async close() {
      if (child.connected) child.disconnect();
      const [code] = await exited;
      assert.equal(code, 0);
    },
  };
}

export async function directDriver(storage?: "file" | "atproto"): Promise<PrivateTableDriver> {
  const directory = storage === "file" ? await mkdtemp(join(tmpdir(), "cells-direct-")) : undefined;
  const file = directory && join(directory, "cells.sqlite");
  let accountId: TestAccount = "colleen";
  const memory = storage === undefined ? openMemoryStore() : undefined;
  const atproto = storage === "atproto" ? {
    ...atprotoConfigFromEnv(), collection: `com.example.run${randomUUID().replaceAll("-", "")}.event`,
  } : undefined;
  const open = async (): Promise<Host> => {
    if (memory) return { ...createCells({ accountId, store: memory, newId: randomUUID }), async close() {} };
    return atproto ? openCells({ accountId, atproto }) : openCells({ accountId, file });
  };
  let host: Host;
  try {
    host = await open();
  } catch (error) {
    if (directory) await rm(directory, { recursive: true, force: true });
    throw error;
  }

  async function create(command: Command) {
    const { id } = await host.execute(command);
    assert.equal(id, command.id);
    return id;
  }

  async function read<Q extends Query>(query: Q): Promise<Extract<ReadModel, { type: Q["type"] }>> {
    const result = await host.query(query);
    assert.equal(result.type, query.type);
    return result as Extract<ReadModel, { type: Q["type"] }>;
  }

  return {
    async useAccount(newAccount) {
      await host.close();
      accountId = newAccount;
      host = await open();
    },
    createOrganization: (name) => create({ type: "CreateOrganization", id: randomUUID(), name }),
    createDatabase: (path, name) => create({ type: "CreateDatabase", id: randomUUID(), ...path, name }),
    createTable: (path, name) => create({ type: "CreateTable", id: randomUUID(), ...path, name }),
    addRecord: (path, name) => create({ type: "AddRecord", id: randomUUID(), ...path, name }),
    async listOrganizations() {
      return (await read({ type: "ListOrganizations" })).organizations;
    },
    async listDatabases(path) {
      return (await read({ type: "ListDatabases", ...path })).databases;
    },
    async listTables(path) {
      return (await read({ type: "ListTables", ...path })).tables;
    },
    async openTable(path) {
      try {
        return await read({ type: "OpenTable", ...path });
      } catch (error) {
        if (error instanceof Unavailable) return { type: "Unavailable" };
        throw error;
      }
    },
    async restart() {
      await host.close();
      host = storage ? startChild(storage, accountId, file, atproto?.collection) : await open();
    },
    async close() {
      try {
        await host.close();
      } finally {
        if (directory) await rm(directory, { recursive: true, force: true });
      }
    },
  };
}
