import { isExpectedVersionConflictError } from "@event-driven-io/emmett";
import { openAtprotoEventStore, type AtprotoEventStoreOptions } from "emmett-atproto";
import { VersionConflict, type CellsEvent, type StreamStore } from "@cells/application";

export function atprotoConfigFromEnv(env: NodeJS.ProcessEnv = process.env): AtprotoEventStoreOptions {
  const { CELLS_ATPROTO_PDS: pds, CELLS_ATPROTO_SPACE: space, CELLS_ATPROTO_REPO: repo,
    CELLS_ATPROTO_ACCESS_TOKEN: token, CELLS_ATPROTO_COLLECTION: collection = "dev.cells.event" } = env;
  if (!pds || !space || !repo || !token) throw new Error("Incomplete Cells AT Protocol connection");
  return {
    pds, space, repo, collection,
    authenticatedFetch(input, init) {
      const headers = new Headers(init?.headers);
      headers.set("Authorization", `Bearer ${token}`);
      return fetch(input, { ...init, headers, redirect: "error" });
    },
  };
}

export function openAtprotoStreamStore(options: AtprotoEventStoreOptions): StreamStore {
  const store = openAtprotoEventStore(options);
  return {
    async append(stream, version, event) {
      try {
        await store.appendToStream(stream, [event], { expectedStreamVersion: version });
      } catch (error) {
        if (isExpectedVersionConflictError(error)) throw new VersionConflict(error);
        throw error;
      }
    },
    async read(stream) {
      const { currentStreamVersion, events } = await store.readStream<CellsEvent>(stream);
      return {
        version: currentStreamVersion,
        events: events.map(({ type, data }) => ({ type, data }) as CellsEvent),
      };
    },
    async listStreams(prefix) {
      return (await store.listStreams()).map(({ name }) => name).filter((name) => name.startsWith(prefix));
    },
  };
}
