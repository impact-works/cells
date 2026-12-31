import { join } from "node:path";
import { publicPath, publishingStream, Unavailable, type TablePath, type PublicDestination } from "@cells/application";
import { PublicWriteDenied, readPublicView } from "@cells/publishing";
import { viewKey } from "@cells/publishing/records";
import type { openSetupStore, ViewSetup } from "@cells/storage/sqlite";

function segment(name: string, fallback: string, camel = false) {
  const words = name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const value = words.map((word, i) => camel && i ? word[0]!.toUpperCase() + word.slice(1) : word).join("");
  return (/^[a-z]/.test(value) ? value : fallback + value).slice(0, 54);
}

function unique(base: string, taken: Set<string>) {
  let candidate = base;
  for (let i = 2; taken.has(candidate); i++) candidate = base + i;
  return candidate;
}

export function collectionFor(views: ViewSetup[], path: TablePath, publisher: string, name: string) {
  const existing = views.find(v => v.stream === publishingStream(path));
  if (existing) return existing.collection;
  const namespace = views.find(v => v.organization === path.organizationId)?.collection.split(".")[2]
    ?? unique(segment(publisher, "publisher"), new Set(views.map(v => v.collection.split(".")[2]!)));
  return unique(`social.cells.${namespace}.views.${segment(name, "view", true)}`, new Set(views.map(v => v.collection)));
}

export const grantFile = (root: string, collection: string) => join(root, viewKey(collection) + ".json");

// This index locates grants and approved streams. Only the events authorize
// delivery. A worker belongs to one reservation, even if a retry replaces it.
export async function publications(journal: Awaited<ReturnType<typeof openSetupStore>>, origin: string,
  deliver: (view: ViewSetup, destination: PublicDestination, signal: AbortSignal) => Promise<boolean>) {
  const views = await journal.views();
  const stop = new AbortController();
  const running = new Map<ViewSetup, Promise<void>>();
  const retries = new Map<string, NodeJS.Timeout>();
  const dirty = new Set<ViewSetup>();
  const destination = ({ repo, collection }: ViewSetup) => ({ repo, collection, origin });

  function notify(stream: string) {
    const view = views.find(v => v.stream === stream);
    if (!view || view.blocked || stop.signal.aborted) return;
    dirty.add(view);
    if (running.has(view)) return;
    clearTimeout(retries.get(stream));
    retries.delete(stream);
    async function run(view: ViewSetup) {
      try {
        while (dirty.delete(view) && !stop.signal.aborted) {
          if (await deliver(view, destination(view), stop.signal) && !view.verified) {
            await journal.markVerified(stream);
            view.verified = 1;
          }
        }
      } catch (error) {
        if (stop.signal.aborted || !views.includes(view)) return;
        if (error instanceof PublicWriteDenied || error instanceof Unavailable) {
          view.blocked = 1;
          await journal.block(stream);
          return;
        }
        retries.set(stream, setTimeout(() => notify(stream), 1000).unref());
      } finally { running.delete(view); }
    }
    running.set(view, run(view));
  }
  return {
    views, notify, retrying: (stream: string) => retries.has(stream),
    async reserve(view: ViewSetup) {
      await journal.reserveView(view);
      views.push(view);
    },
    async release(stream: string) {
      const index = views.findIndex(v => v.stream === stream && !v.verified);
      if (index < 0) throw new Unavailable();
      await journal.releaseView(stream);
      clearTimeout(retries.get(stream));
      retries.delete(stream);
      dirty.delete(views[index]!);
      views.splice(index, 1);
    },
    async readPublic(path: string) {
      const view = views.find(v => v.verified && v.address === path && publicPath(v.collection) === path);
      if (!view) throw new Unavailable();
      return readPublicView(destination(view));
    },
    async close() {
      stop.abort();
      for (const timer of retries.values()) clearTimeout(timer);
      await Promise.all(running.values());
    },
  };
}
