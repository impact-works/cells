import { isDeepStrictEqual } from "node:util";

export const schemaCollection = "com.atproto.lexicon.schema";

export function roomsLexicon(collection) {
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

export async function readRooms({ origin, repo, collection }, signal) {
  const rooms = new Map();
  const seen = new Set();
  let cursor;
  do {
    const response = await fetch(publicEndpoint(origin, "listRecords", { repo, collection, ...(cursor ? { cursor } : {}) }),
      { redirect: "error", signal });
    if (!response.ok) throw new Error("Could not read all public Rooms");
    const body = await response.json();
    if (!object(body) || !Array.isArray(body.records)) throw invalid();
    for (const record of body.records) {
      const id = envelope(record, repo, collection);
      const { name } = record.value;
      if (rooms.has(id) || typeof name !== "string" || !isDeepStrictEqual(record.value, { $type: collection, name })) throw invalid();
      rooms.set(id, { cid: record.cid, name });
    }
    cursor = body.cursor;
    if (cursor !== undefined) {
      if (typeof cursor !== "string" || !cursor || seen.has(cursor) || body.records.length === 0) throw invalid();
      seen.add(cursor);
    }
  } while (cursor);
  return rooms;
}
