import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { publishingStream, type PublicDestination, type TablePath } from "@cells/application";
import { publicEndpoint, readRecord, readRooms, roomsLexicon, schemaCollection } from "../../../scripts/rooms-yaml.mjs";

export class PublicWriteDenied extends Error {}

export async function deliverRooms(
  path: TablePath,
  destination: PublicDestination,
  rooms: { id: string; name: string }[],
  writeFetch: typeof fetch,
  signal: AbortSignal,
) {
  const { origin, repo, collection } = destination;
  const lexicon = roomsLexicon(collection);
  const expected = new Map(rooms.map(({ id, name }) => {
    const key = createHash("sha256").update(JSON.stringify([publishingStream(path), id])).digest("hex");
    return [key, name];
  }));

  async function createRecord(target: string, rkey: string, record: object) {
    const response = await writeFetch(publicEndpoint(origin, "createRecord"), {
      method: "POST", redirect: "error", signal, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repo, collection: target, rkey, record, validate: false }),
    });
    await response.body?.cancel();
    if (response.status === 401 || response.status === 403) throw new PublicWriteDenied("Public repository write authorization failed");
    if (!response.ok) throw new Error(`Public repository write failed (${response.status})`);
  }

  function requireMatchingRooms(actual: Map<string, string>) {
    for (const [key, name] of actual) {
      if (!expected.has(key) || expected.get(key) !== name) throw new Error("Unexpected content in the public Rooms collection");
    }
  }

  const storedSchema = await readRecord(destination, schemaCollection, collection, signal);
  if (storedSchema !== undefined && !isDeepStrictEqual(storedSchema, lexicon)) throw new Error("Unexpected public Rooms Lexicon");
  const existing = await readRooms(destination, signal);
  requireMatchingRooms(existing);
  if (storedSchema === undefined) await createRecord(schemaCollection, collection, lexicon);
  for (const [key, name] of expected) {
    if (!existing.has(key)) await createRecord(collection, key, { $type: collection, name });
  }

  signal.throwIfAborted();
  const verifiedSchema = await readRecord(destination, schemaCollection, collection, signal);
  if (!isDeepStrictEqual(verifiedSchema, lexicon)) throw new Error("Could not verify the Rooms Lexicon anonymously");
  const verified = await readRooms(destination, signal);
  requireMatchingRooms(verified);
  if (verified.size !== expected.size) throw new Error("Could not verify all Rooms anonymously");
}
