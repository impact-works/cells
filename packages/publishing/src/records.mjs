import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

export const schemaCollection = "com.atproto.lexicon.schema";

export function rowLexicon(collection) {
  return {
    $type: schemaCollection, lexicon: 1, id: collection,
    defs: { main: { type: "record", key: "any", record: {
      type: "object", required: ["name"], properties: { name: { type: "string" } },
    } } },
  };
}

export function publicEndpoint(origin, nsid, params = {}) {
  const url = new URL(`/xrpc/com.atproto.repo.${nsid}`, origin);
  url.search = new URLSearchParams(params).toString();
  return url;
}

export function checkedDestination(origin, repo, collection) {
  const url = new URL(origin);
  if (!["https:", "http:"].includes(url.protocol) || url.origin !== origin
    || !/^did:[a-z0-9]+:[A-Za-z0-9._:%-]+$/.test(repo)
    || !/^(?:[a-zA-Z][a-zA-Z0-9-]*\.){2,}[a-zA-Z][a-zA-Z0-9]*$/.test(collection)) {
    throw new Error("Invalid public repository, DID or collection");
  }
}

const recordKey = /^(?!\.{1,2}$)[a-zA-Z0-9._~:-]{1,512}$/;
const object = (value) => Boolean(value && typeof value === "object" && !Array.isArray(value));
const invalid = () => new Error("Invalid public repository response");

function envelope(record, repo, collection) {
  const prefix = `at://${repo}/${collection}/`;
  if (!object(record) || typeof record.uri !== "string" || !record.uri.startsWith(prefix)
    || typeof record.cid !== "string" || !record.cid || !object(record.value)) throw invalid();
  const id = record.uri.slice(prefix.length);
  if (!recordKey.test(id)) throw invalid();
  return id;
}

export async function readRecord({ origin, repo }, collection, rkey, signal) {
  const response = await fetch(publicEndpoint(origin, "getRecord", { repo, collection, rkey }), { redirect: "error", signal });
  const body = await response.json();
  if ((response.status === 400 || response.status === 404) && body?.error === "RecordNotFound") return undefined;
  if (!response.ok || envelope(body, repo, collection) !== rkey) throw invalid();
  return body.value;
}

export async function readRows({ origin, repo, collection }, signal) {
  const rows = new Map();
  const seen = new Set();
  let cursor;
  do {
    const response = await fetch(publicEndpoint(origin, "listRecords", { repo, collection, ...(cursor ? { cursor } : {}) }),
      { redirect: "error", signal });
    if (!response.ok) throw new Error("Could not read all public rows");
    const body = await response.json();
    if (!object(body) || !Array.isArray(body.records)) throw invalid();
    for (const record of body.records) {
      const id = envelope(record, repo, collection);
      const { name } = record.value;
      if (rows.has(id) || typeof name !== "string" || !isDeepStrictEqual(record.value, { $type: collection, name })) throw invalid();
      rows.set(id, { cid: record.cid, name });
    }
    cursor = body.cursor;
    if (cursor !== undefined) {
      if (typeof cursor !== "string" || !cursor || seen.has(cursor) || body.records.length === 0) throw invalid();
      seen.add(cursor);
    }
  } while (cursor);
  return rows;
}

export const viewCollection = "social.cells.view";
export const viewKey = (collection) => createHash("sha256").update(collection).digest("hex");

export async function readView({ origin, repo }, key, signal) {
  checkedDestination(origin, repo, viewCollection);
  if (!/^[0-9a-f]{64}$/.test(key)) throw invalid();
  const record = await readRecord({ origin, repo }, viewCollection, key, signal);
  const { name, publisher, collection } = record ?? {};
  if (typeof name !== "string" || typeof publisher !== "string" || typeof collection !== "string" ||
      !isDeepStrictEqual(record, { $type: viewCollection, name, publisher, collection }) || viewKey(collection) !== key) {
    throw new Error("Invalid public View");
  }
  checkedDestination(origin, repo, collection);
  const schema = await readRecord({ origin, repo }, schemaCollection, collection, signal);
  if (!isDeepStrictEqual(schema, rowLexicon(collection))) throw new Error("Missing or invalid rows Lexicon");
  return { name, publisher, collection };
}
