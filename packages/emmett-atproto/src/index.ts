import {
  ExpectedVersionConflictError,
  type AppendToStreamResult, type Event, type ReadStreamResult, type ReadEventMetadataWithoutGlobalPosition,
} from "@event-driven-io/emmett";
import { decodeRecord, encodeRecord, isObject, recordKey, type StreamEvent } from "./records.js";

export interface AtprotoEventStoreOptions {
  pds: string;
  space: string;
  repo: string;
  collection: string;
  authenticatedFetch: typeof fetch;
}

export interface AtprotoEventStore {
  readStream<E extends Event>(name: string): Promise<ReadStreamResult<E, ReadEventMetadataWithoutGlobalPosition>>;
  appendToStream<E extends Event>(
    name: string, events: readonly E[], options: { expectedStreamVersion: bigint },
  ): Promise<AppendToStreamResult>;
  listStreams(): Promise<{ name: string; firstEvent: StreamEvent }[]>;
}

class SpaceRequestError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(`AT Protocol Space request failed (${status} ${code})`);
  }
}

const listRecords = "com.atproto.space.listRecords";
const applyWrites = "com.atproto.space.applyWrites";

function streamVersion(events: StreamEvent[]): bigint {
  events.sort((first, second) => first.metadata.streamPosition < second.metadata.streamPosition ? -1
    : first.metadata.streamPosition > second.metadata.streamPosition ? 1 : 0);
  if (events.some(({ metadata }, i) => metadata.streamPosition !== BigInt(i + 1))) {
    throw new Error("Non-contiguous AT Protocol event stream");
  }
  return BigInt(events.length);
}

export function openAtprotoEventStore({
  pds, space, repo, collection, authenticatedFetch,
}: AtprotoEventStoreOptions): AtprotoEventStore {
  const origin = URL.parse(pds);
  if (!origin) throw new TypeError("Invalid PDS origin");
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
  if ((origin.protocol !== "https:" && !(origin.protocol === "http:" && loopback))
      || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) {
    throw new TypeError("Expected an HTTPS PDS origin or a local loopback HTTP origin");
  }
  if (!space || !repo.startsWith("did:") || !collection) throw new TypeError("Incomplete Space connection");
  const baseUrl = origin.origin;

  async function request(method: string, params: URLSearchParams, body?: string) {
    const url = new URL(`/xrpc/${method}`, baseUrl);
    url.search = params.toString();
    const response = await authenticatedFetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
      ...(body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body }),
    });
    const result: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      const code = isObject(result) && typeof result.error === "string" && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(result.error)
        ? result.error : "XrpcError";
      throw new SpaceRequestError(response.status, code);
    }
    if (!isObject(result)) throw new Error("Malformed AT Protocol Space response");
    return result;
  }

  async function scan(name?: string) {
    const groups = new Map<string, StreamEvent[]>();
    const params = new URLSearchParams({ space, repo, collection, limit: "50" });
    const seen = new Set<string>();
    for (;;) {
      const { records, cursor } = await request(listRecords, params);
      if (!Array.isArray(records)) throw new Error("Malformed AT Protocol Space record list");
      for (const record of records) {
        const event = decodeRecord(record, collection, `${space}/${repo}`);
        const stream = event.metadata.streamName;
        if (name !== undefined && name !== stream) continue;
        const events = groups.get(stream);
        if (events) events.push(event);
        else groups.set(stream, [event]);
      }
      if (cursor === undefined) return groups;
      if (typeof cursor !== "string" || !cursor || seen.has(cursor)) {
        throw new Error("Invalid AT Protocol Space cursor");
      }
      seen.add(cursor);
      params.set("cursor", cursor);
    }
  }

  async function readStream<E extends Event>(name: string): Promise<ReadStreamResult<E, ReadEventMetadataWithoutGlobalPosition>> {
    if (!name || !name.isWellFormed()) throw new TypeError("Expected a well-formed stream name");
    const events = (await scan(name)).get(name) ?? [];
    const currentStreamVersion = streamVersion(events);
    // The record envelope is validated here. The caller owns the domain event schema.
    return { currentStreamVersion, streamExists: currentStreamVersion > 0n, events } as
      ReadStreamResult<E, ReadEventMetadataWithoutGlobalPosition>;
  }

  return {
    readStream,
    async appendToStream(name, events, { expectedStreamVersion: expected }) {
      if (typeof expected !== "bigint" || expected < 0n) throw new TypeError("Expected a non-negative bigint stream version");
      if (events.length === 0 || events.length > 200) throw new RangeError("Expected 1 to 200 events");
      const { currentStreamVersion: current } = await readStream(name);
      if (current !== expected) throw new ExpectedVersionConflictError(current, expected);
      const writes = events.map((event, i) => {
        const position = expected + BigInt(i + 1);
        return {
          $type: `${applyWrites}#create`,
          collection, rkey: recordKey(name, position),
          value: encodeRecord(collection, name, position, event),
        };
      });
      const body = JSON.stringify({ space, repo, validate: false, writes });
      if (Buffer.byteLength(body) > 1_000_000) throw new RangeError("AT Protocol Space batch exceeds 1,000,000 bytes");
      try {
        await request(applyWrites, new URLSearchParams(), body);
      } catch (error) {
        if (error instanceof SpaceRequestError && error.status === 400 && error.code === "RecordAlreadyExists") {
          const { currentStreamVersion: actual } = await readStream(name);
          if (actual > expected) throw new ExpectedVersionConflictError(actual, expected);
        }
        throw error;
      }
      return { nextExpectedStreamVersion: expected + BigInt(events.length), createdNewStream: expected === 0n };
    },
    async listStreams() {
      const groups = await scan();
      return [...groups.keys()].sort().map((name) => {
        const events = groups.get(name)!;
        streamVersion(events);
        return { name, firstEvent: events[0]! };
      });
    },
  };
}
