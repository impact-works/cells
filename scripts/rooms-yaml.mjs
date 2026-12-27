import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";
import { checkedDestination, readRecord, readRooms, roomsLexicon, schemaCollection } from "@cells/publishing/rooms";

const quote = (value) => JSON.stringify(value).replace(/[\u007f-\u009f\u2028\u2029]/g,
  (character) => "\\u" + character.charCodeAt(0).toString(16).padStart(4, "0"));

async function run() {
  const [origin, repo, collection, ...extra] = process.argv.slice(2);
  if (!origin || !repo || !collection || extra.length) throw new Error("Usage: rooms-yaml.mjs <origin> <did> <collection>");
  checkedDestination(origin, repo, collection);
  const destination = { origin, repo, collection };
  const signal = AbortSignal.timeout(15_000);
  const schema = await readRecord(destination, schemaCollection, collection, signal);
  if (!isDeepStrictEqual(schema, roomsLexicon(collection))) throw new Error("Missing or invalid Rooms Lexicon");
  const rooms = await readRooms(destination, signal);
  const yaml = [...rooms.keys()].sort().map((id) => `- id: ${quote(id)}\n  name: ${quote(rooms.get(id).name)}\n`).join("");
  process.stdout.write(yaml || "[]\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await run();
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not read Rooms");
    process.exitCode = 1;
  }
}
