import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Unavailable, type Command, type PublishViewResult, type Query, type TablePath } from "@cells/application";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { ElicitRequestSchema, type ElicitResult } from "@modelcontextprotocol/sdk/types.js";
import type { PublicRepoFixture } from "./public-repo.js";
import { requests, unavailable } from "./requests.js";
import type { Driver, TestAccount } from "./world.js";

type Prompt = typeof ElicitRequestSchema._output["params"];
type Elicit = (params: Prompt) => Promise<ElicitResult>;

const tools = {
  CreateOrganization: "create_organization", CreateDatabase: "create_database",
  CreateTable: "create_table", AddRecord: "add_record", EditCell: "edit_cell",
  ListOrganizations: "list_organizations", ListDatabases: "list_databases",
  ListTables: "list_tables", OpenTable: "open_table",
  PreviewPublication: "preview_publication", GetPublicationStatus: "get_publication_status",
};

export async function openMcpClient(file: string, accountId: TestAccount, {
  repo, env, elicit,
}: {
  repo?: PublicRepoFixture;
  env?: Record<string, string>;
  elicit?: Elicit;
} = {}): Promise<Client> {
  const client = new Client({ name: "cells-test", version: "0.0.0" },
    elicit ? { capabilities: { elicitation: { form: {} } } } : undefined);
  if (elicit) client.setRequestHandler(ElicitRequestSchema, ({ params }) => elicit(params));
  const launcher = repo ? "./publishing-host.ts" : "../../packages/local/src/stdio.ts";
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["--import", "tsx", fileURLToPath(new URL(launcher, import.meta.url)), file, accountId],
    env: repo?.env ?? env,
  });
  try {
    await client.connect(transport);
    return client;
  } catch (error) {
    await transport.close();
    throw error;
  }
}

export async function mcpDriver(repo?: PublicRepoFixture): Promise<Driver> {
  const directory = await mkdtemp(join(tmpdir(), "cells-mcp-"));
  const file = join(directory, "cells.sqlite");
  let accountId: TestAccount = repo ? "matt" : "colleen";
  let client: Client;
  let review: { answer: (value: ElicitResult) => void; result: Promise<Record<string, unknown>> } | undefined;
  let onPrompt: Elicit | undefined;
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

  const request = ({ type, ...args }: Command | Query) => call(tools[type], type === "ListOrganizations" ? undefined : args);
  const api = requests(request, request, repo);

  async function previewPublication(path: TablePath) {
    const preview = await api.previewPublication(path);
    if (preview.type === "Unavailable") return preview;

    // Leave the tool call pending while the scenario reviews the prompt.
    const shown = Promise.withResolvers<Prompt>();
    const answer = Promise.withResolvers<ElicitResult>();
    onPrompt = (params) => {
      shown.resolve(params);
      return answer.promise;
    };
    const priorPrompts = promptCount;
    const result = call("publish_view", path).then((outcome) => {
      assert.equal(promptCount, priorPrompts + 1, "One confirmation for the reviewed summary");
      return outcome;
    });
    const params = await Promise.race([shown.promise, result.then(() => assert.fail("Expected a publication confirmation"))]);
    review = { answer: answer.resolve, result };
    assert.equal(params.mode, "form");
    assert.equal(params.message, [
      `Publish the ${preview.tableName} Default View?`,
      `${preview.organizationName} · ${preview.databaseName}`, preview.message,
    ].join("\n\n"));
    return preview;
  }

  function respond(value: ElicitResult) {
    assert.ok(review);
    const { answer, result } = review;
    review = undefined;
    answer(value);
    return result;
  }

  async function publishView({ organizationId, databaseId, tableId }: TablePath) {
    if (review) return await respond({ action: "accept", content: { publish: true } }) as PublishViewResult;
    const priorPrompts = promptCount;
    try {
      return await call("publish_view", { organizationId, databaseId, tableId }) as PublishViewResult;
    } finally {
      assert.equal(promptCount, priorPrompts, "No confirmation for an unavailable or already public View");
    }
  }

  async function reopen(as: TestAccount) {
    await stop();
    client = await connect(as);
    accountId = as;
  }

  async function stop() {
    try {
      if (review) await respond({ action: "cancel" });
    } finally {
      await client.close();
    }
  }

  return {
    ...api,
    previewPublication: (path) => previewPublication(path).catch(unavailable),
    publishView: (command) => publishView(command).catch(unavailable),
    async cancelPublication() {
      assert.equal((await respond({ action: "cancel" })).type, "PublicationCancelled");
    },
    useAccount: reopen,
    stop,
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
