import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { publishingStream, type PublicDestination, type TablePath } from "@cells/application";
import { publicEndpoint, readRecord, readRooms, roomsLexicon, schemaCollection } from "../../../scripts/rooms-yaml.mjs";

export class PublicWriteDenied extends Error {}

export async function deliverRooms(
  path: TablePath,
  destination: PublicDestination,
  rooms: { id: string; name: string; earlierNames: ReadonlySet<string> }[],
  writeFetch: typeof fetch,
  signal: AbortSignal,
) {
  const { origin, repo, collection } = destination;
  const lexicon = roomsLexicon(collection);
  const expected = new Map(rooms.map(({ id, ...room }) => {
    const key = createHash("sha256").update(JSON.stringify([publishingStream(path), id])).digest("hex");
    return [key, room];
  }));

  async function writeRecord(target: string, rkey: string, record: object, swapRecord?: string) {
    const response = await writeFetch(publicEndpoint(origin, swapRecord === undefined ? "createRecord" : "putRecord"), {
      method: "POST", redirect: "error", signal, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repo, collection: target, rkey, record, validate: false, swapRecord }),
    });
    await response.body?.cancel();
    if (response.status === 401 || response.status === 403) throw new PublicWriteDenied("Public repository write authorization failed");
    if (!response.ok) throw new Error(`Public repository write failed (${response.status})`);
  }

  const storedSchema = await readRecord(destination, schemaCollection, collection, signal);
  if (storedSchema !== undefined && !isDeepStrictEqual(storedSchema, lexicon)) throw new Error("Unexpected public Rooms Lexicon");
  const existing = await readRooms(destination, signal);
  for (const [key, { name }] of existing) {
    const room = expected.get(key);
    if (!room || (room.name !== name && !room.earlierNames.has(name))) {
      throw new Error("Unexpected content in the public Rooms collection");
    }
  }
  if (storedSchema === undefined) await writeRecord(schemaCollection, collection, lexicon);
  for (const [key, { name }] of expected) {
    const current = existing.get(key);
    if (current?.name !== name) await writeRecord(collection, key, { $type: collection, name }, current?.cid);
  }

  signal.throwIfAborted();
  const verifiedSchema = await readRecord(destination, schemaCollection, collection, signal);
  if (!isDeepStrictEqual(verifiedSchema, lexicon)) throw new Error("Could not verify the Rooms Lexicon anonymously");
  const verified = await readRooms(destination, signal);
  if (verified.size !== expected.size || [...verified].some(([key, { name }]) => expected.get(key)?.name !== name)) {
    throw new Error("Could not verify all Rooms anonymously");
  }
}
