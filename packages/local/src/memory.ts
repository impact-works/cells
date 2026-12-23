import { getInMemoryEventStore, isExpectedVersionConflictError } from "@event-driven-io/emmett";
import { type CellsEvent, type StreamStore, VersionConflict } from "@cells/application";

export function openMemoryStore(): StreamStore {
  const store = getInMemoryEventStore();
  const streams = new Set<string>();
  return {
    async append(stream, version, event) {
      try {
        await store.appendToStream(stream, [structuredClone(event)], { expectedStreamVersion: version });
      } catch (error) {
        if (isExpectedVersionConflictError(error)) throw new VersionConflict(error);
        throw error;
      }
      streams.add(stream);
    },
    async read(stream) {
      const { currentStreamVersion, events } = await store.readStream<CellsEvent>(stream);
      return {
        version: currentStreamVersion,
        events: structuredClone(events.map(({ type, data }) => ({ type, data }) as CellsEvent)),
      };
    },
    async listStreams(prefix) {
      return [...streams].filter((stream) => stream.startsWith(prefix)).sort();
    },
  };
}
