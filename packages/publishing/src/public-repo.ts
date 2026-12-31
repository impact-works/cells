import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { publishingStream, type PublicView, type PublicDestination, type TablePath } from "@cells/application";
import { publicEndpoint, readRecord, readRows, rowLexicon, schemaCollection } from "./records.mjs";

export class PublicWriteDenied extends Error {}

export async function deliverRows(
  path: TablePath,
  destination: PublicDestination,
  rows: { id: string; name: string; earlierNames: ReadonlySet<string> }[],
  writeFetch: typeof fetch,
  signal: AbortSignal,
  view: { name: string; publisher: string },
) {
  const { origin, repo, collection } = destination;
  const lexicon = rowLexicon(collection);
  const expected = new Map(rows.map(({ id, ...row }) => {
    const key = createHash("sha256").update(JSON.stringify([publishingStream(path), id])).digest("hex");
    return [key, row];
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

  const key = viewKey(collection);
  const metadata = { $type: viewCollection, name: view.name, publisher: view.publisher, collection };
  const currentView = await readRecord(destination, viewCollection, key, signal);
  if (currentView && !isDeepStrictEqual(currentView, metadata)) throw new Error("Unexpected public View");
  const storedSchema = await readRecord(destination, schemaCollection, collection, signal);
  if (storedSchema !== undefined && !isDeepStrictEqual(storedSchema, lexicon)) throw new Error("Unexpected public rows Lexicon");
  const existing = await readRows(destination, signal);
  for (const [key, { name }] of existing) {
    const row = expected.get(key);
    if (!row || (row.name !== name && !row.earlierNames.has(name))) {
      throw new Error("Unexpected content in the public rows collection");
    }
  }
  if (storedSchema === undefined) await writeRecord(schemaCollection, collection, lexicon);
  for (const [key, { name }] of expected) {
    const current = existing.get(key);
    if (current?.name !== name) await writeRecord(collection, key, { $type: collection, name }, current?.cid);
  }

  signal.throwIfAborted();
  const verifiedSchema = await readRecord(destination, schemaCollection, collection, signal);
  if (!isDeepStrictEqual(verifiedSchema, lexicon)) throw new Error("Could not verify the rows Lexicon anonymously");
  const verified = await readRows(destination, signal);
  if (verified.size !== expected.size || [...verified].some(([key, { name }]) => expected.get(key)?.name !== name)) {
    throw new Error("Could not verify all rows anonymously");
  }

  if (!currentView) await writeRecord(viewCollection, key, metadata);
  if (!isDeepStrictEqual(await readRecord(destination, viewCollection, key, signal), metadata)) {
    throw new Error("Could not verify the public View");
  }
}

const viewCollection = "social.cells.view";
const viewKey = (collection: string) => createHash("sha256").update(collection).digest("hex");

export async function readPublicView(destination: PublicDestination): Promise<PublicView> {
  const { collection, origin, repo } = destination;
  const key = viewKey(collection);
  const signal = AbortSignal.timeout(15_000);
  const record = await readRecord(destination, viewCollection, key, signal);
  const { name, publisher } = record ?? {};
  if (typeof name !== "string" || typeof publisher !== "string" ||
    !isDeepStrictEqual(record, { $type: viewCollection, name, publisher, collection }) ||
    !isDeepStrictEqual(await readRecord(destination, schemaCollection, collection, signal), rowLexicon(collection))) {
    throw new Error("Invalid public View");
  }
  const records = await readRows(destination, signal);
  return { name, publisher, origin, collection, uri: `at://${repo}/${viewCollection}/${key}`,
    rows: [...records].map(([id, { name }]) => ({ id, name })) };
}
