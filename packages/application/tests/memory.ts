import { randomUUID } from "node:crypto";
import { createCells, VersionConflict, type CellsEvent, type StreamStore } from "@cells/application";

export function openMemoryStore(): StreamStore {
  const streams = new Map<string, CellsEvent[]>();
  return {
    async read(stream) {
      const events = streams.get(stream) ?? [];
      return { version: BigInt(events.length), events: structuredClone(events) };
    },
    async append(stream, expectedVersion, event) {
      const events = streams.get(stream) ?? [];
      if (BigInt(events.length) !== expectedVersion) throw new VersionConflict();
      events.push(structuredClone(event));
      streams.set(stream, events);
    },
    async listStreams(prefix) {
      return [...streams.keys()].filter((stream) => stream.startsWith(prefix)).sort();
    },
  };
}

export function createTestCells(accountId: string) {
  return createCells({ accountId, store: openMemoryStore(), newId: randomUUID });
}
