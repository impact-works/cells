import { setTimeout as delay } from "node:timers/promises";
import { getInMemoryEventStore } from "@event-driven-io/emmett";
import { createPublicationDelivery, databaseStream, publishingStream,
  type CellsEvent, type OrganizationAccess, type PublishingConfig, type StreamStore } from "@cells/application";
import { deliverRooms, PublicWriteDenied } from "./public-repo.js";

type DeliveryEvent = Extract<CellsEvent, { type: "ViewMadePublic" | "RecordAdded" | "CellEdited" }>;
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
  const retries = new Set<string>();

  async function retry(task: "feed" | "delivery", work: () => Promise<void>) {
    let grantReported = false;
    for (let interval = 50; !stop.signal.aborted; interval = Math.min(1_000, interval * 2)) {
      try {
        await work();
        retries.delete(task);
        return;
      } catch (error) {
        if (stop.signal.aborted) return;
        retries.add(task);
        if (task === "delivery" && error instanceof PublicWriteDenied && !grantReported) {
          grantReported = true;
          console.error("Cells publication could not write to the public repository. Check the Group Host write grant.");
        }
        await delay(interval, undefined, { signal: stop.signal }).catch(() => undefined);
      }
    }
  }

  async function deliver() {
    const work = await publication.outstanding();
    if (!work) return;
    const { revision, destination, rooms } = work;
    await deliverRooms(path, destination, rooms, writeFetch, AbortSignal.any([stop.signal, AbortSignal.timeout(15_000)]));
    if (!stop.signal.aborted) await publication.recordPublication({ type: "RecordPublication", revision, destination });
  }

  consumer.reactor({
    processorId: "publish-rooms",
    eachBatch: () => retry("delivery", deliver),
  });

  const database = databaseStream(path);
  const publishing = publishingStream(path);

  function relevant(stream: string, event: CellsEvent): event is DeliveryEvent {
    return (stream === publishing && event.type === "ViewMadePublic")
      || (stream === database && (event.type === "RecordAdded" || event.type === "CellEdited")
        && event.data.tableId === path.tableId);
  }

  const positions = new Map<string, bigint>();
  let dirty = false;
  let feeding: Promise<void> | undefined;

  async function feedStreams() {
    for (const stream of [publishing, database]) {
      if (stop.signal.aborted) return;
      const { version, events } = await store.read(stream);
      const start = Number(positions.get(stream) ?? 0n);
      const pending = events.slice(start).filter((event) => relevant(stream, event));
      if (pending.length) await source.appendToStream(stream, pending);
      positions.set(stream, version);
    }
  }

  async function feed() {
    while (dirty && !stop.signal.aborted) {
      dirty = false;
      await retry("feed", feedStreams);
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
    onAppend(stream: string, event: CellsEvent) {
      if (relevant(stream, event)) notify();
    },
    async whenCaughtUp() {
      await feeding;
      await consumer.whenCaughtUp({ timeout: 4_000 });
    },
    retrying: () => retries.size > 0,
    async close() {
      stop.abort();
      await feeding;
      await consumer.close();
      await source.close();
    },
  };
}
