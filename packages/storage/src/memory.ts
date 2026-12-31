import { getInMemoryEventStore } from "@event-driven-io/emmett";
import type { SystemInvitationEmails, SystemInvitationEmailStatus, StreamStore } from "@cells/application";
import { emmettStreams } from "./emmett.js";

export function openMemoryStore(): StreamStore {
  const store = emmettStreams(getInMemoryEventStore());
  const streams = new Set<string>();
  return {
    async append(stream, version, event) {
      await store.append(stream, version, structuredClone(event));
      streams.add(stream);
    },
    async read(stream) {
      return structuredClone(await store.read(stream));
    },
    async listStreams(prefix) {
      return [...streams].filter((stream) => stream.startsWith(prefix)).sort();
    },
  };
}

export function openMemorySystemInvitationEmails(): SystemInvitationEmails {
  const attempts = new Map<string, SystemInvitationEmailStatus>();
  return {
    async read(id, issue) { return attempts.get(`${id}/${issue}`); },
    async record(id, issue, status) { attempts.set(`${id}/${issue}`, status); },
  };
}
