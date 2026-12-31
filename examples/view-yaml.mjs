import { pathToFileURL } from "node:url";
import { readView, readRows } from "@cells/publishing/records";

const quote = (value) => JSON.stringify(value).replace(/[\u007f-\u009f\u2028\u2029]/g,
  (character) => "\\u" + character.charCodeAt(0).toString(16).padStart(4, "0"));

async function run() {
  const [origin, uri, ...extra] = process.argv.slice(2);
  const match = /^at:\/\/([^/]+)\/social\.cells\.view\/([^/]+)$/.exec(uri);
  if (!origin || !match || extra.length) throw new Error("Usage: view-yaml.mjs <origin> <view-at-uri>");
  const [, repo, key] = match;
  const signal = AbortSignal.timeout(15_000);
  const { collection } = await readView({ origin, repo }, key, signal);
  const rows = await readRows({ origin, repo, collection }, signal);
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
