import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Unavailable, type PublishViewResult, type Query, type ReadModel } from "@cells/application";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { ElicitRequestSchema, type ElicitResult } from "@modelcontextprotocol/sdk/types.js";
import { roomsPath, type PublicRepoFixture } from "./public-repo.js";
import type { PublishingDriver } from "./publishing.js";
import type { TestAccount } from "./world.js";

export async function openMcpClient(file: string, accountId: TestAccount, {
  repo, env, elicit,
}: {
  repo?: PublicRepoFixture;
  env?: Record<string, string>;
  elicit?: (params: typeof ElicitRequestSchema._output["params"]) => Promise<ElicitResult>;
} = {}): Promise<Client> {
  const client = new Client({ name: "cells-test", version: "0.0.0" },
    elicit ? { capabilities: { elicitation: { form: {} } } } : undefined);
  if (elicit) client.setRequestHandler(ElicitRequestSchema, ({ params }) => elicit(params));
  const launcher = repo ? "./publishing-host.ts" : "../../packages/local/src/stdio.ts";
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["--import", "tsx", fileURLToPath(new URL(launcher, import.meta.url)), file, accountId],
    env: repo ? { CELLS_TEST_DESTINATION: JSON.stringify(repo.destination), CELLS_TEST_WRITE_TOKEN: repo.writeToken } : env,
  });
  try {
    await client.connect(transport);
    return client;
  } catch (error) {
    await transport.close();
    throw error;
  }
}

export async function mcpDriver(repo?: PublicRepoFixture): Promise<PublishingDriver> {
  const directory = await mkdtemp(join(tmpdir(), "cells-mcp-"));
  const file = join(directory, "cells.sqlite");
  let accountId: TestAccount = "colleen";
  let client: Client;
  let review: { answer: ReturnType<typeof Promise.withResolvers<ElicitResult>>; result: Promise<Record<string, unknown>> } | undefined;
  let onPrompt: NonNullable<Parameters<typeof openMcpClient>[2]>["elicit"];
  let promptCount = 0;
  const connect = (as: TestAccount) => openMcpClient(file, as, {
    repo,
    async elicit(params) {
      promptCount++;
      const prompt = onPrompt;
      onPrompt = undefined;
      assert.ok(prompt, "Unexpected publication confirmation");
      return prompt(params);
    },
  });
  try {
    client = await connect(accountId);
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }

  async function call(name: string, args?: Record<string, unknown>) {
    const result = await client.callTool({ name, arguments: args });
    if (result.isError) {
      const content = result.content;
      if (Array.isArray(content) && content.length === 1 && content[0].type === "text" && content[0].text === "Unavailable") {
        throw new Unavailable();
      }
      assert.fail(`${name} failed: ${JSON.stringify(result)}`);
    }
    assert.ok(result.structuredContent && typeof result.structuredContent === "object", `${name} did not return structured content`);
    return result.structuredContent as Record<string, unknown>;
  }

  async function create(tool: string, name: string, path: Record<string, string> = {}, id: string = randomUUID()) {
    assert.deepEqual(await call(tool, { ...path, id, name }), { id });
    return id;
  }

  async function read<Type extends Query["type"]>(tool: string, type: Type, path?: Record<string, string>) {
    const result = await call(tool, path);
    assert.ok("type" in result);
    assert.equal(result.type, type);
    return result as Extract<ReadModel, { type: Type }>;
  }

  async function reopen(as: TestAccount) {
    await stop();
    client = await connect(as);
    accountId = as;
  }

  async function stop() {
    if (review) {
      review.answer.resolve({ action: "cancel" });
      await review.result;
      review = undefined;
    }
    await client.close();
  }

  return {
    stop,
    async previewPublication(path) {
      try {
        const preview = await read("preview_publication", "PreviewPublication", path);
        const shown = Promise.withResolvers<void>();
        const answer = Promise.withResolvers<ElicitResult>();
        onPrompt = async (params) => {
          try {
            assert.equal(params.mode, "form");
            assert.equal(params.message, [
              `Publish the ${preview.tableName} Default View?`,
              `${preview.organizationName} · ${preview.databaseName}`, preview.message,
            ].join("\n\n"));
            shown.resolve();
            return await answer.promise;
          } catch (error) {
            shown.reject(error);
            throw error;
          }
        };
        const priorPrompts = promptCount;
        const result = call("publish_view", path).then((outcome) => {
          assert.equal(promptCount, priorPrompts + 1, "One confirmation for the reviewed summary");
          return outcome;
        });
        await Promise.race([shown.promise, result.then(() => assert.fail("Expected a publication confirmation"))]);
        review = { answer, result };
        return preview;
      } catch (error) {
        if (error instanceof Unavailable) return { type: "Unavailable" };
        throw error;
      }
    },
    async cancelPublication() {
      assert.ok(review);
      const pending = review;
      review = undefined;
      pending.answer.resolve({ action: "cancel" });
      assert.equal((await pending.result).type, "PublicationCancelled");
    },
    async publishView({ organizationId, databaseId, tableId }) {
      try {
        const pending = review;
        review = undefined;
        if (pending) {
          pending.answer.resolve({ action: "accept", content: { publish: true } });
          return await pending.result as PublishViewResult;
        }
        const priorPrompts = promptCount;
        try {
          return await call("publish_view", { organizationId, databaseId, tableId }) as PublishViewResult;
        } finally {
          assert.equal(promptCount, priorPrompts, "No confirmation for an unavailable or already public View");
        }
      } catch (error) {
        if (error instanceof Unavailable) return { type: "Unavailable" };
        throw error;
      }
    },
    publicationStatus: (path) => read("get_publication_status", "GetPublicationStatus", path),
    useAccount: reopen,
    createOrganization: (name) => create("create_organization", name),
    createDatabase: (path, name) => create("create_database", name, path, repo && roomsPath.databaseId),
    createTable: async (path, name) => {
      const tables = await read("list_tables", "ListTables", path);
      return create("create_table", name, path, repo && !tables.tables.length ? roomsPath.tableId : undefined);
    },
    addRecord: (path, name) => create("add_record", name, path),
    async listOrganizations() {
      return (await read("list_organizations", "ListOrganizations")).organizations;
    },
    async listDatabases(path) {
      return (await read("list_databases", "ListDatabases", path)).databases;
    },
    async listTables(path) {
      return (await read("list_tables", "ListTables", path)).tables;
    },
    async openTable(path) {
      try {
        return await read("open_table", "OpenTable", path);
      } catch (error) {
        if (error instanceof Unavailable) return { type: "Unavailable" };
        throw error;
      }
    },
    restart: () => reopen(accountId),
    async close() {
      try {
        await stop();
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    },
  };
}
