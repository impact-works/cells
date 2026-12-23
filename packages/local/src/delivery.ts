import { setTimeout as delay } from "node:timers/promises";
import { getInMemoryEventStore } from "@event-driven-io/emmett";
import { createPublicationDelivery, databaseStream, publishingStream,
  type CellsEvent, type OrganizationAccess, type PublishingConfig, type StreamStore } from "@cells/application";
import { deliverRooms, PublicWriteDenied } from "./public-repo.js";

type DeliveryEvent = Extract<CellsEvent, { type: "ViewMadePublic" | "RecordAdded" }>;
type ConsumerOptions = {
  store: StreamStore;
  accountId: string;
  preconfiguredOrganization?: OrganizationAccess;
  publishing: PublishingConfig;
  writeFetch: typeof fetch;
};

export async function openPublicationConsumer(options: ConsumerOptions) {
  const { store, publishing: { path }, writeFetch } = options;
  const publication = createPublicationDelivery(options);
  const source = getInMemoryEventStore();
  const consumer = source.consumer<DeliveryEvent>({ pulling: { batchDeadlineInMs: 25 } });
  const stop = new AbortController();
  let deliveryRetry = false;
  let feedRetry = false;
  let grantReported = false;

  async function retry(work: () => Promise<void>, observe: (pending: boolean, error?: unknown) => void) {
    for (let interval = 50; !stop.signal.aborted; interval = Math.min(1_000, interval * 2)) {
      try {
        await work();
        observe(false);
        return;
      } catch (error) {
        if (stop.signal.aborted) return;
        observe(true, error);
        await delay(interval, undefined, { signal: stop.signal }).catch(() => undefined);
      }
    }
  }

  consumer.reactor({
    processorId: "publish-rooms",
    async eachBatch() {
      await retry(async () => {
        const work = await publication.outstanding();
        if (!work) return;
        await deliverRooms(path, work.destination, work.rooms, writeFetch,
          AbortSignal.any([stop.signal, AbortSignal.timeout(15_000)]));
        if (!stop.signal.aborted) await publication.recordPublication({
          type: "RecordPublication", revision: work.revision, destination: work.destination,
        });
      }, (pending, error) => {
        deliveryRetry = pending;
        if (!pending) grantReported = false;
        if (error instanceof PublicWriteDenied && !grantReported) {
          grantReported = true;
          console.error("Cells publication could not write to the public repository. Check the Group Host write grant.");
        }
      });
    },
  });

  const database = databaseStream(path);
  const publishing = publishingStream(path);
  const positions = new Map<string, bigint>();
  let dirty = false;
  let feeding: Promise<void> | undefined;

  async function feed() {
    while (dirty && !stop.signal.aborted) {
      dirty = false;
      await retry(async () => {
        for (const stream of [publishing, database]) {
          if (stop.signal.aborted) return;
          const { version, events } = await store.read(stream);
          const pending = events.slice(Number(positions.get(stream) ?? 0n)).filter((event): event is DeliveryEvent =>
            (event.type === "ViewMadePublic" && stream === publishing)
              || (event.type === "RecordAdded" && event.data.tableId === path.tableId && stream === database));
          if (pending.length) await source.appendToStream(stream, pending);
          positions.set(stream, version);
        }
      }, (pending) => { feedRetry = pending; });
    }
  }

  function notify() {
    if (stop.signal.aborted) return;
    dirty = true;
    feeding ??= feed().finally(() => {
      feeding = undefined;
      if (dirty) notify();
    });
  }

  const running = consumer.start();
  try {
    await Promise.race([running, consumer.whenStarted()]);
    notify();
  } catch (error) {
    await source.close();
    throw error;
  }
  return {
    notify,
    async whenCaughtUp() {
      await feeding;
      await consumer.whenCaughtUp({ timeout: 4_000 });
    },
    retrying: () => deliveryRetry || feedRetry,
    async close() {
      stop.abort();
      await feeding;
      await consumer.close();
      await source.close();
    },
  };
}
