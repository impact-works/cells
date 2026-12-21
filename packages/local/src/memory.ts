import { getInMemoryEventStore, isExpectedVersionConflictError } from "@event-driven-io/emmett";
import { type OrganizationEvent, type OrganizationStore, VersionConflict } from "@cells/application";

export function openMemoryStore(): OrganizationStore {
  const store = getInMemoryEventStore();
  const organizationIds = new Set<string>();
  return {
    async append(id, version, event) {
      try {
        await store.appendToStream(id, [structuredClone(event)], { expectedStreamVersion: version });
      } catch (error) {
        if (isExpectedVersionConflictError(error)) throw new VersionConflict(error);
        throw error;
      }
      if (event.type === "OrganizationCreated") organizationIds.add(id);
    },
    async read(id) {
      const { currentStreamVersion, events } = await store.readStream<OrganizationEvent>(id);
      return {
        version: currentStreamVersion,
        events: structuredClone(events.map(({ type, data }) => ({ type, data }) as OrganizationEvent)),
      };
    },
    async organizationIds() {
      return [...organizationIds].sort();
    },
  };
}
