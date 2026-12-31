import { createServer } from "node:http";
import { once } from "node:events";
import { createHash, randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import type { PublicDestination } from "@cells/application";
import { nclt as organization, roomCollection, roomsPath } from "./nclt.js";
export { organization, roomCollection, roomsPath };
export const schemaCollection = "com.atproto.lexicon.schema";

type PublicRecord = { uri: string; cid: string; value: Record<string, unknown> };
export const roomSchema = {
  $type: schemaCollection,
  lexicon: 1,
  id: roomCollection,
  defs: { main: { type: "record", key: "any", record: {
    type: "object", required: ["name"], properties: { name: { type: "string" } },
  } } },
};

type RepoAccess = { destination: PublicDestination; writeFetch: typeof fetch };

export function fixtureOptions(accountId: string, repo?: RepoAccess) {
  if (!repo || accountId !== organization.accountId) return { accountId };
  return {
    accountId, preconfiguredOrganization: organization,
    publishing: { path: roomsPath, destination: repo.destination, writeFetch: repo.writeFetch },
  };
}

export function childOptions(accountId: string) {
  const access = process.env.CELLS_TEST_PUBLIC_REPO;
  if (!access) return { accountId };
  const { destination, writeToken } = JSON.parse(access);
  return fixtureOptions(accountId, { destination, writeFetch: fixtureWriteFetch(writeToken) });
}

export function fixtureWriteFetch(writeToken: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(init?.headers);
    headers.set("Authorization", `Bearer ${writeToken}`);
    return fetch(input, { ...init, headers });
  };
}

export async function publicRepoFixture() {
  const repo = "did:plc:abcdefghijklmnopqrstuvwx";
  const records = new Map<string, PublicRecord>();
  const writeToken = randomUUID();
  const controls = {
    blocked: false, loseReply: false, incomplete: false, writeRequests: 0,
    beforeWrite: undefined as undefined | (() => Promise<void>),
  };
  function put(collection: string, key: string, value: Record<string, unknown>) {
    const uri = `at://${repo}/${collection}/${key}`;
    const record = { uri, value, cid: createHash("sha256").update(JSON.stringify(value)).digest("hex") };
    records.set(`${collection}/${key}`, record);
    return record;
  }
  const server = createServer(async (request, response) => {
    function send(status: number, value: unknown) {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify(value));
    }
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    const endpoint = url.pathname.replace("/xrpc/", "");
    const params = url.searchParams;
    const collection = params.get("collection");
    const isPut = endpoint === "com.atproto.repo.putRecord";
    if (request.method === "POST" && (isPut || endpoint === "com.atproto.repo.createRecord")) {
      controls.writeRequests++;
      if (request.headers.authorization !== `Bearer ${writeToken}`) return send(401, { error: "AuthenticationRequired" });
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (body.repo !== repo || (!body.collection.startsWith("social.cells.") && body.collection !== schemaCollection)) {
        return send(403, { error: "ScopeMissing" });
      }
      if (isPut && !body.collection.includes(".views.")) return send(403, { error: "ScopeMissing" });
      if (controls.blocked) return send(503, { error: "Unavailable" });
      await controls.beforeWrite?.();
      const current = records.get(`${body.collection}/${body.rkey}`);
      if (!isPut && current) return send(400, { error: "RecordAlreadyExists" });
      if (isPut && "swapRecord" in body && body.swapRecord !== (current?.cid ?? null)) {
        return send(400, { error: "InvalidSwap" });
      }
      const { uri, cid } = put(body.collection, body.rkey, body.record);
      if (controls.loseReply) {
        controls.loseReply = false;
        return response.destroy();
      }
      return send(200, { uri, cid });
    }
    if (request.method !== "GET" || params.get("repo") !== repo || request.headers.authorization) {
      return send(400, { error: "InvalidRequest" });
    }
    if (endpoint === "com.atproto.repo.getRecord") {
      const record = records.get(`${collection}/${params.get("rkey")}`);
      return record ? send(200, record) : send(400, { error: "RecordNotFound" });
    }
    if (endpoint === "com.atproto.repo.listRecords") {
      const values = [...records.values()].filter(({ uri }) => uri.startsWith(`at://${repo}/${collection}/`))
        .sort((a, b) => b.uri.localeCompare(a.uri));
      const offset = Number(params.get("cursor") ?? "0");
      if (controls.incomplete && offset > 0) return send(503, { error: "Unavailable" });
      return send(200, { records: values.slice(offset, offset + 1),
        ...(offset + 1 < values.length ? { cursor: String(offset + 1) } : {}) });
    }
    if (endpoint === "com.atproto.repo.describeRepo") {
      return send(200, { did: repo, collections: [...new Set([...records.keys()].map((key) => key.split("/")[0]))].sort() });
    }
    return send(404, { error: "NotFound" });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const origin = `http://127.0.0.1:${address.port}`;
  const destination = { origin, repo, collection: roomCollection };
  return {
    env: { CELLS_TEST_PUBLIC_REPO: JSON.stringify({ destination, writeToken }) },
    controls, destination, writeToken, writeFetch: fixtureWriteFetch(writeToken), put,
    readEndpoint(nsid: string, params: Record<string, string> = {}) {
      return fetch(`${origin}/xrpc/${nsid}?${new URLSearchParams({ repo, ...params })}`);
    },
    putView() {
      put("social.cells.view", createHash("sha256").update(roomCollection).digest("hex"),
        { $type: "social.cells.view", name: "Rooms", publisher: "NCLT", collection: roomCollection });
    },
    async yaml() {
      const reader = fileURLToPath(new URL("../../../examples/view-yaml.mjs", import.meta.url));
      return (await promisify(execFile)(process.execPath, [reader, origin,
        `at://${repo}/social.cells.view/${createHash("sha256").update(roomCollection).digest("hex")}`], { timeout: 8_000 })).stdout;
    },
    async close() {
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    },
  };
}

export type PublicRepoFixture = Awaited<ReturnType<typeof publicRepoFixture>>;
