import { openAtprotoEventStore, type AtprotoEventStoreOptions } from "emmett-atproto";
import type { StreamStore } from "@cells/application";
import { emmettStreams } from "./emmett.js";

export function atprotoConfigFromEnv(env: NodeJS.ProcessEnv = process.env): AtprotoEventStoreOptions {
  const { CELLS_ATPROTO_PDS: pds, CELLS_ATPROTO_SPACE: space, CELLS_ATPROTO_REPO: repo,
    CELLS_ATPROTO_ACCESS_TOKEN: token, CELLS_ATPROTO_COLLECTION: collection = "social.cells.event" } = env;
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
    ...emmettStreams(store),
    async listStreams(prefix) {
      return (await store.listStreams()).map(({ name }) => name).filter((name) => name.startsWith(prefix));
    },
  };
}
