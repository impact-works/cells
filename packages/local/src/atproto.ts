import { isExpectedVersionConflictError } from "@event-driven-io/emmett";
import { openAtprotoEventStore, type AtprotoEventStoreOptions } from "emmett-atproto";
import { VersionConflict, type OrganizationEvent, type OrganizationStore } from "@cells/application";

const streamPrefix = "Organization-";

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

export function openAtprotoOrganizationStore(options: AtprotoEventStoreOptions): OrganizationStore {
  const store = openAtprotoEventStore(options);
  return {
    async append(id, version, event) {
      try {
        await store.appendToStream(streamPrefix + id, [event], { expectedStreamVersion: version });
      } catch (error) {
        if (isExpectedVersionConflictError(error)) throw new VersionConflict(error);
        throw error;
      }
    },
    async read(id) {
      const { currentStreamVersion, events } = await store.readStream<OrganizationEvent>(streamPrefix + id);
      return {
        version: currentStreamVersion,
        events: events.map(({ type, data }) => ({ type, data }) as OrganizationEvent),
      };
    },
    async organizationIds() {
      const streams = await store.listStreams();
      return streams.flatMap(({ name, firstEvent }) => {
        if (!name.startsWith(streamPrefix) || firstEvent.type !== "OrganizationCreated") return [];
        const id = name.slice(streamPrefix.length);
        return id !== "" && firstEvent.data.id === id ? [id] : [];
      });
    },
  };
}
