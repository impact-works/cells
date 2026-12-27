type Destination = { origin: string; repo: string; collection: string };

export function checkedDestination(origin: string, repo: string, collection: string): void;
export const schemaCollection: "com.atproto.lexicon.schema";
export function roomsLexicon(collection: string): object;
export function publicEndpoint(origin: string, nsid: string, params?: Record<string, string>): URL;
export function readRecord(destination: Pick<Destination, "origin" | "repo">, collection: string, rkey: string,
  signal: AbortSignal): Promise<Record<string, unknown> | undefined>;
export function readRooms(destination: Destination, signal: AbortSignal): Promise<Map<string, { cid: string; name: string }>>;
