import { isExpectedVersionConflictError, type EventStore } from "@event-driven-io/emmett";
import { VersionConflict, type CellsEvent, type StreamStore } from "@cells/application";

type Store = Pick<EventStore, "readStream"> & {
  appendToStream(stream: string, events: CellsEvent[], options: { expectedStreamVersion: bigint }): Promise<unknown>;
};

export function emmettStreams(store: Store): Pick<StreamStore, "read" | "append"> {
  return {
    async read(stream) {
      const { currentStreamVersion, events } = await store.readStream<CellsEvent>(stream);
      return { version: currentStreamVersion, events: events.map(({ type, data }) => ({ type, data }) as CellsEvent) };
    },
    async append(stream, version, event) {
      try {
        await store.appendToStream(stream, [event], { expectedStreamVersion: version });
      } catch (error) {
        if (isExpectedVersionConflictError(error)) throw new VersionConflict(error);
        throw error;
      }
    },
  };
}
