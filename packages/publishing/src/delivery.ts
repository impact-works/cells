import { setTimeout as delay } from "node:timers/promises";
import { createPublicationDelivery, databaseStream, publishingStream,
  type CellsEvent, type OrganizationAccess, type PublishingConfig, type StreamStore } from "@cells/application";
import { deliverRows, PublicWriteDenied } from "./public-repo.js";

type ConsumerOptions = {
  store: StreamStore;
  accountId: string;
  preconfiguredOrganization?: OrganizationAccess;
  publishing: PublishingConfig;
  writeFetch: typeof fetch;
};

export { deliverRows, readPublicView, PublicWriteDenied } from "./public-repo.js";

export async function deliverPublication(options: ConsumerOptions, signal: AbortSignal) {
  const publication = createPublicationDelivery(options);
  const work = await publication.outstanding();
  if (!work || signal.aborted) return;
  const { revision, destination, rows } = work;
  await deliverRows(options.publishing.path, destination, rows, options.writeFetch,
    AbortSignal.any([signal, AbortSignal.timeout(15_000)]), work);
  if (!signal.aborted) await publication.recordPublication({ type: "RecordPublication", revision, destination });
}

export function openPublicationConsumer(options: ConsumerOptions) {
  const { publishing: { path } } = options;
  const database = databaseStream(path);
  const publishing = publishingStream(path);
  const stop = new AbortController();
  let dirty = false;
  let running: Promise<void> | undefined;
  let retrying = false;

  async function run() {
    let interval = 50;
    let grantReported = false;
    while (dirty && !stop.signal.aborted) {
      dirty = false;
      try {
        await deliverPublication(options, stop.signal);
        retrying = false;
        interval = 50;
        grantReported = false;
      } catch (error) {
        if (stop.signal.aborted) break;
        dirty = true;
        retrying = true;
        if (error instanceof PublicWriteDenied && !grantReported) {
          grantReported = true;
          console.error("Cells publication could not write to the public repository. Check the Group Host write grant.");
        }
        await delay(interval, undefined, { signal: stop.signal }).catch(() => undefined);
        interval = Math.min(1_000, interval * 2);
      }
    }
    retrying = false;
    running = undefined;
  }

  function notify() {
    if (stop.signal.aborted) return;
    dirty = true;
    running ??= Promise.resolve().then(run);
  }

  async function drain() {
    while (running) await running;
  }

  notify();
  return {
    notify,
    onAppend(stream: string, event: CellsEvent) {
      if ((stream === publishing && event.type === "ViewMadePublic")
          || (stream === database && (event.type === "RecordAdded" || event.type === "CellEdited")
            && event.data.tableId === path.tableId)) notify();
    },
    async whenCaughtUp() {
      const timeout = new AbortController();
      try {
        await Promise.race([
          drain(),
          delay(4_000, undefined, { signal: timeout.signal, ref: false }).then(() => {
            throw new Error("Publication delivery did not catch up");
          }),
        ]);
      } finally {
        timeout.abort();
      }
    },
    retrying: () => retrying,
    async close() {
      stop.abort();
      await running;
    },
  };
}
