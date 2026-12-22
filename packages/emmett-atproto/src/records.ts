import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { Event, ReadEvent, ReadEventMetadataWithoutGlobalPosition } from "@event-driven-io/emmett";

export type StreamEvent = ReadEvent<Event, ReadEventMetadataWithoutGlobalPosition>;
type JsonObject = Record<string, unknown>;

export function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const positionWidth = 20;

export function recordKey(streamName: string, position: bigint): string {
  const streamHash = createHash("sha256").update(streamName, "utf8").digest("hex");
  return `s${streamHash}-${position.toString().padStart(positionWidth, "0")}`;
}

const reservedMetadata = ["streamName", "streamPosition", "checkpoint", "globalPosition"];
const stringMetadata = ["messageId", "correlationId", "causationId", "traceId", "spanId"];

function isSupportedMetadata(metadata: unknown): metadata is JsonObject {
  return isObject(metadata)
    && reservedMetadata.every((key) => !Object.hasOwn(metadata, key))
    && stringMetadata.every((key) => metadata[key] === undefined || typeof metadata[key] === "string");
}

function isSchemaVersion(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function stringifyJson(value: JsonObject): string {
  try {
    const json = JSON.stringify(value);
    if (isDeepStrictEqual(value, JSON.parse(json))) return json;
  } catch {
    // Report invalid data without including its contents.
  }
  throw new TypeError("Event data and custom metadata must round-trip as plain JSON");
}

export function encodeRecord(collection: string, streamName: string, position: bigint, event: Event) {
  const suppliedMetadata = "metadata" in event ? event.metadata : {};
  if (typeof event.type !== "string" || !event.type || !isObject(event.data)
      || (event.kind !== undefined && event.kind !== "Event")
      || !isSupportedMetadata(suppliedMetadata)) {
    throw new TypeError("Invalid event or reserved metadata");
  }
  const schemaVersion = event.schemaVersion ?? 1;
  if (!isSchemaVersion(schemaVersion)) throw new TypeError("Invalid event schema version");

  const { timestamp, messageId, ...custom } = suppliedMetadata;
  const metadata: JsonObject = { ...custom };
  if (timestamp !== undefined) {
    if (!(timestamp instanceof Date) || !Number.isFinite(timestamp.getTime())) {
      throw new TypeError("Event timestamp must be a valid Date");
    }
    metadata.timestamp = timestamp.toISOString();
  }
  if (messageId !== undefined) {
    if (typeof messageId !== "string" || !messageId) throw new TypeError("Invalid event message ID");
    metadata.messageId = messageId;
  }
  return {
    $type: collection,
    formatVersion: 1,
    streamName,
    position: position.toString(),
    event: stringifyJson({ type: event.type, data: event.data, schemaVersion, metadata }),
  };
}

export function decodeRecord(record: unknown, collection: string, repoPath: string): StreamEvent {
  const invalid = () => new Error("Malformed AT Protocol event record");
  if (!isObject(record) || record.collection !== collection || typeof record.rkey !== "string"
      || !isObject(record.value)) throw invalid();
  const { $type, formatVersion, streamName, position, event } = record.value;
  if ($type !== collection || formatVersion !== 1 || typeof streamName !== "string" || !streamName
      || typeof position !== "string" || !/^[1-9]\d{0,19}$/.test(position)
      || typeof event !== "string") throw invalid();
  const streamPosition = BigInt(position);
  if (record.rkey !== recordKey(streamName, streamPosition)) throw invalid();

  let parsed: unknown;
  try {
    parsed = JSON.parse(event);
  } catch {
    throw invalid();
  }
  if (!isObject(parsed) || typeof parsed.type !== "string" || !parsed.type
      || !isObject(parsed.data) || !isSchemaVersion(parsed.schemaVersion) || !isSupportedMetadata(parsed.metadata)) throw invalid();

  const { timestamp, messageId, ...custom } = parsed.metadata;
  if (messageId !== undefined && (typeof messageId !== "string" || !messageId)) throw invalid();
  const date = typeof timestamp === "string" ? new Date(timestamp) : undefined;
  if (timestamp !== undefined && (!date || !Number.isFinite(date.getTime()) || date.toISOString() !== timestamp)) {
    throw invalid();
  }
  return {
    kind: "Event", type: parsed.type, data: parsed.data, schemaVersion: parsed.schemaVersion,
    metadata: {
      ...custom,
      ...(date ? { timestamp: date } : {}),
      messageId: messageId ?? `${repoPath}/${collection}/${record.rkey}`,
      streamName,
      streamPosition,
    },
  };
}
