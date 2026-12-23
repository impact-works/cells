import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { on, once } from "node:events";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Unavailable, type Command, type Query, type ReadModel } from "@cells/application";
import { openCells, openCellsOnStore } from "@cells/local";
import { openMemoryStore } from "../../packages/local/src/memory.js";
import { atprotoTestConfig } from "./atproto.js";
import type { Reply, Request } from "./child.js";
import { organization, roomsPath, type PublicRepoFixture } from "./public-repo.js";
import type { TestAccount } from "./world.js";
import type { PublishingDriver } from "./publishing.js";

type Host = Awaited<ReturnType<typeof openCells>>;

function startChild(storage: "file" | "atproto", accountId: string, file: string | undefined, collection: string | undefined, publicRepo?: PublicRepoFixture): Host {
  const env = { ...process.env };
  if (collection) env.CELLS_ATPROTO_COLLECTION = collection;
  if (publicRepo && accountId === "matt") {
    env.CELLS_TEST_PUBLIC_REPO = JSON.stringify({ destination: publicRepo.destination, writeToken: publicRepo.writeToken });
  }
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

export async function directDriver(storage?: "file" | "atproto", publicRepo?: PublicRepoFixture): Promise<PublishingDriver> {
  const directory = storage === "file" ? await mkdtemp(join(tmpdir(), "cells-direct-")) : undefined;
  const file = directory && join(directory, "cells.sqlite");
  let accountId: TestAccount = "colleen";
  const memory = storage === undefined ? openMemoryStore() : undefined;
  const atproto = storage === "atproto" ? atprotoTestConfig() : undefined;
  const open = async (): Promise<Host> => {
    const options = {
      accountId,
      preconfiguredOrganization: publicRepo && accountId === "matt" ? organization : undefined,
      publishing: publicRepo && accountId === "matt"
        ? { path: roomsPath, destination: publicRepo.destination, writeFetch: publicRepo.writeFetch } : undefined,
    };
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

  async function create(command: Command) {
    const { id } = await host!.execute(command);
    assert.equal(id, command.id);
    return id;
  }

  async function read<Q extends Query>(query: Q): Promise<Extract<ReadModel, { type: Q["type"] }>> {
    const result = await host!.query(query);
    assert.equal(result.type, query.type);
    return result as Extract<ReadModel, { type: Q["type"] }>;
  }

  let firstTable = true;
  return {
    async useAccount(newAccount) {
      await host?.close();
      host = undefined;
      accountId = newAccount;
      host = await open();
    },
    createOrganization: (name) => create({ type: "CreateOrganization", id: randomUUID(), name }),
    createDatabase: (path, name) => create({ type: "CreateDatabase", id: publicRepo ? roomsPath.databaseId : randomUUID(), ...path, name }),
    async createTable(path, name) {
      const id = publicRepo && firstTable ? roomsPath.tableId : randomUUID();
      firstTable = false;
      return create({ type: "CreateTable", id, ...path, name });
    },
    async previewPublication(path) {
      try {
        return await read({ type: "PreviewPublication", ...path });
      } catch (error) {
        if (error instanceof Unavailable) return { type: "Unavailable" };
        throw error;
      }
    },
    async publishView(command) {
      try {
        return await host!.publishView(command);
      } catch (error) {
        if (error instanceof Unavailable) return { type: "Unavailable" };
        throw error;
      }
    },
    publicationStatus: (path) => read({ type: "GetPublicationStatus", ...path }),
    async cancelPublication() {
      // The direct client dismisses the preview without submitting a command.
    },
    async stop() {
      await host?.close();
      host = undefined;
    },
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
      await host?.close();
      host = undefined;
      host = storage ? startChild(storage, accountId, file, atproto?.collection, publicRepo) : await open();
    },
    async close() {
      try {
        await host?.close();
        host = undefined;
      } finally {
        if (directory) await rm(directory, { recursive: true, force: true });
      }
    },
  };
}
