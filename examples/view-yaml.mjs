import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";
import { checkedDestination, readRecord, readRows, rowLexicon, schemaCollection } from "@cells/publishing/records";

const quote = (value) => JSON.stringify(value).replace(/[\u007f-\u009f\u2028\u2029]/g,
  (character) => "\\u" + character.charCodeAt(0).toString(16).padStart(4, "0"));

async function run() {
  const [origin, repo, collection, ...extra] = process.argv.slice(2);
  if (!origin || !repo || !collection || extra.length) throw new Error("Usage: view-yaml.mjs <origin> <did> <collection>");
  checkedDestination(origin, repo, collection);
  const destination = { origin, repo, collection };
  const signal = AbortSignal.timeout(15_000);
  const schema = await readRecord(destination, schemaCollection, collection, signal);
  if (!isDeepStrictEqual(schema, rowLexicon(collection))) throw new Error("Missing or invalid rows Lexicon");
  const rows = await readRows(destination, signal);
  const yaml = [...rows.keys()].sort().map((id) => `- id: ${quote(id)}\n  name: ${quote(rows.get(id).name)}\n`).join("");
  process.stdout.write(yaml || "[]\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await run();
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not read rows");
    process.exitCode = 1;
  }
}
