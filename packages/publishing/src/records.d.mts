type Destination = { origin: string; repo: string; collection: string };

export function checkedDestination(origin: string, repo: string, collection: string): void;
export const schemaCollection: "com.atproto.lexicon.schema";
export function rowLexicon(collection: string): object;
export function publicEndpoint(origin: string, nsid: string, params?: Record<string, string>): URL;
export function readRecord(destination: Pick<Destination, "origin" | "repo">, collection: string, rkey: string,
  signal: AbortSignal): Promise<Record<string, unknown> | undefined>;
export function readRows(destination: Destination, signal: AbortSignal): Promise<Map<string, { cid: string; name: string }>>;
export const viewCollection: "social.cells.view";
export function viewKey(collection: string): string;
export function readView(destination: Pick<Destination, "origin" | "repo">, key: string,
  signal: AbortSignal): Promise<{ name: string; publisher: string; collection: string }>;
