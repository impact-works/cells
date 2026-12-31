import { webOrigin as localOrigin } from "./local.js";
import { randomUUID } from "node:crypto";
import { mkdir, lstat, rm } from "node:fs/promises";
import { join } from "node:path";
import { commandSchema, createCells, organizationStream, querySchema, Unavailable,
  createPublicationDelivery, publishingStream, publishViewSchema, readTable, type TablePath, type PublicDestination,
  type Account, type Cells, type NamedEntity, type StreamStore } from "@cells/application";
import { openAtprotoStreamStore } from "@cells/storage/atproto";
import { openSetupStore } from "@cells/storage/sqlite";
import { loadConfig, openGroupHost, saveConfig } from "./group-host.js";
import { deliverRows } from "@cells/publishing";
import { publications, collectionFor, grantFile } from "./publications.js";
import { historyScope, origin, provision, approve, publicationScope, revokeGrant, type ServiceProof } from "./provision.js";

// Only a new, validated request can initiate provider consent.
export class ProofRequired extends Unavailable {}

export interface Groups {
  origin?: string;
  authorize?(file: string, destination: PublicDestination, did: string, proof: ServiceProof): Promise<void>;
  writer?(file: string, destination: PublicDestination, did: string): Promise<typeof fetch>;
  discard?(file: string, reserved?: boolean): Promise<void>;
  setup(file: string, name: string, did: string, proof: ServiceProof): Promise<string>;
  connect(file: string, repo: string, did: string): Promise<StreamStore>;
}

const localGroups: Groups = {
  origin,
  async authorize(file, { repo, collection }, did, proof) {
    const grant = await approve(repo, `at:space/${repo}/social.cells.private/cells`, did, proof, false, publicationScope(collection));
    try { await saveConfig(file, grant); }
    catch (error) { await revokeGrant(grant); throw error; }
  },
  async discard(file, reserved = false) {
    // A restart can repeat disposal after removing the file but before
    // releasing the reservation. Only a reserved grant can be retried.
    try {
      const grant = await loadConfig(file).catch(error => {
        if (error.code !== "ENOENT") throw error;
      });
      if (grant) await revokeGrant(grant);
    } catch (error) {
      if (!reserved) await rm(file, { force: true });
      throw error;
    }
    await rm(file, { force: true });
  },
  async writer(file, { repo, collection }, did) {
    const grant = await loadConfig(file);
    if (grant.origin !== origin || grant.repo !== repo || grant.member !== did ||
        grant.scope !== publicationScope(collection)) throw new Unavailable();
    return (await openGroupHost(file)).publicFetch;
  },
  async setup(file, name, did, proof) {
    const grant = await provision(name, did, proof);
    await saveConfig(file, grant);
    return grant.repo;
  },
  async connect(file, repo, did) {
    const grant = await loadConfig(file);
    if (grant.origin !== origin || grant.repo !== repo || grant.member !== did ||
        grant.scope !== historyScope(false).replace("authority=self", "authority=" + repo) ||
        grant.collection !== "social.cells.event" || grant.space !== `at:space/${repo}/social.cells.private/cells`) throw new Unavailable();
    const { atproto } = await openGroupHost(file);
    return openAtprotoStreamStore(atproto);
  },
};

export async function organizations(root: string, groups: Groups = localGroups, webOrigin: string = localOrigin) {
  await mkdir(root, { recursive: true, mode: 0o700 });
  const info = await lstat(root);
  if (!info.isDirectory() || info.uid !== process.getuid?.() || (info.mode & 0o077)) throw Error("Expected a private Cells directory");
  const journal = await openSetupStore(join(root, "setup.sqlite"));
  // A Group refresh token rotates on use. Serialize reads as well as writes
  // across browser and MCP sessions sharing this installation.
  const pending = new Map<string, Promise<unknown>>();
  async function serial<T>(id: string, work: () => Promise<T>): Promise<T> {
    const job = (pending.get(id) ?? Promise.resolve()).then(work, work);
    pending.set(id, job);
    try { return await job; }
    finally { if (pending.get(id) === job) pending.delete(id); }
  }

  const network = groups.origin ?? origin;
  const delivery = await publications(journal, network, async (view, destination, signal): Promise<boolean> => {
    const { organization: organizationId, databaseId, tableId, account: accountId, did } = view;
    const path = { organizationId, databaseId, tableId };
    async function privateHistory() {
      const setup = await journal.get(organizationId);
      if (!setup?.ready || setup.repo !== destination.repo || setup.account !== accountId) throw new Unavailable();
      const store = await groups.connect(join(root, organizationId + ".json"), destination.repo, did);
      return { store, ...createPublicationDelivery({ store, accountId, publishing: { path, destination } }) };
    }
    const work = await serial(organizationId, async () => {
      if (!delivery.views.includes(view)) return false;
      const history = await privateHistory();
      const outstanding = await history.outstanding();
      if (outstanding) return outstanding;
      if (view.verified) return true;
      // A lost reply can hide either a completed publication or an approval
      // that never committed. Only an empty private stream frees the grant.
      const { events, version } = await history.store.read(view.stream);
      if (!events.length && version === 0n) {
        await serial("publication", async () => {
          await groups.discard?.(grantFile(root, view.collection), true);
          await delivery.release(view.stream);
        });
      }
      return events.some(e => e.type === "PublicationCompleted");
    });
    if (signal.aborted) return false;
    if (typeof work === "boolean") return work;
    if (!groups.writer) throw new Unavailable();
    const writer = await groups.writer(grantFile(root, view.collection), destination, did);
    await deliverRows(path, destination, work.rows, writer, AbortSignal.any([signal, AbortSignal.timeout(15_000)]), work);
    if (signal.aborted) return false;
    await serial(organizationId, async () => (await privateHistory()).recordPublication({
      type: "RecordPublication", revision: work.revision, destination,
    }));
    return true;
  });
  for (const view of delivery.views) delivery.notify(view.stream);

  function forAccount(account: Account, proof?: ServiceProof, current = () => true): Cells {
    function check() { if (!current()) throw new Unavailable(); }
    async function access(id: string, creation?: NamedEntity, table?: TablePath) {
      check();
      const file = join(root, id + ".json");
      const previous = await journal.get(id);
      let repo = previous?.repo;
      if (!previous && creation) {
        if (!proof) throw new ProofRequired();
        await journal.reserve(id, account.id, creation.name);
        check();
        repo = await groups.setup(file, creation.name, account.did, async method => {
          check();
          const token = await proof(method);
          check();
          return token;
        });
        await journal.connected(id, repo);
      } else if (!previous || previous.account !== account.id || (creation ? previous.name !== creation.name : !previous.ready)) {
        throw new Unavailable();
      }
      if (!repo) throw new Unavailable();
      check();
      const store = await groups.connect(file, repo, account.did);
      const { events } = await store.read(organizationStream(id));
      const first = events[0];
      if (first || !creation || previous?.ready) {
        if (events.length !== 1 || first?.type !== "OrganizationCreated" || first.data.accountId !== account.id ||
            first.data.id !== id || first.data.name !== previous?.name || first.data.creatorDid !== account.did) throw new Unavailable();
      }
      check();
      const path = table && { organizationId: id, databaseId: table.databaseId, tableId: table.tableId };
      const stream = path && publishingStream(path);
      let publishing;
      if (path && groups.authorize) {
        const { view } = await readTable(store, account.id, path);
        const collection = collectionFor(delivery.views, path, previous!.name, view.table.name);
        publishing = { path, destination: { repo, origin: network, collection } };
      }
      const guarded: StreamStore = {
        ...store,
        async append(key, version, event) {
          check();
          if (event.type === "ViewMadePublic") {
            if (!proof) throw new ProofRequired();
            const { destination, path, address } = event.data;
            const file = grantFile(root, destination.collection);
            // A new decision always requires fresh consent. A reservation
            // without its decision can be left by an interrupted append.
            const prior = delivery.views.find(v => v.stream === key);
            if (prior) {
              if (prior.verified || version !== 0n) throw new Unavailable();
              await groups.discard?.(file, true);
              await delivery.release(key);
            }
            await groups.authorize!(file, destination, account.did, async method => {
              check();
              const token = await proof(method);
              check();
              return token;
            });
            try {
              check();
              await delivery.reserve({ stream: key, organization: id, collection: destination.collection, address,
                databaseId: path.databaseId, tableId: path.tableId, account: account.id, did: account.did,
                repo: destination.repo, verified: 0, blocked: 0 });
              if (!current()) {
                await delivery.release(key);
                throw new Unavailable();
              }
            } catch (error) {
              await groups.discard?.(file);
              throw error;
            }
          }
          try { await store.append(key, version, event); }
          finally {
            if (event.type === "ViewMadePublic") delivery.notify(key);
          }
        },
      };
      return createCells({ accountId: account.id, creatorDid: account.did, store: guarded, newId: randomUUID,
        publishing, retrying: () => !!stream && delivery.retrying(stream) });
    }

    return {
      async execute(input) {
        const command = commandSchema.parse(input);
        const creation = command.type === "CreateOrganization";
        const id = creation ? command.id : command.organizationId;
        return serial(id, async () => {
          const cells = await access(id, creation ? command : undefined);
          try {
            const result = await cells.execute(command);
            check();
            if (creation) await journal.complete(id);
            return result;
          } finally {
            if ("tableId" in command) delivery.notify(publishingStream(command));
          }
        });
      },
      async query(input) {
        const query = querySchema.parse(input);
        check();
        if (query.type === "ListOrganizations") {
          const organizations: NamedEntity[] = [];
          let incomplete = false;
          for (const { id } of await journal.list(account.id)) {
            try {
              const result = await serial(id, async () => (await access(id)).query(query));
              if (result.type === "ListOrganizations") organizations.push(...result.organizations.filter(org => org.id === id));
            } catch (error) {
              if (!(error instanceof Unavailable)) incomplete = true;
            }
          }
          check();
          return { type: query.type, organizations, ...(incomplete && { incomplete }) };
        }
        const table = query.type === "GetPublicationStatus" || query.type === "PreviewPublication" ? query : undefined;
        const result = await serial(query.organizationId, async () => (await access(query.organizationId, undefined, table)).query(query));
        check();
        if (result.type === "GetPublicationStatus" && table) {
          const view = delivery.views.find(v => v.stream === publishingStream(table));
          if (view?.verified && result.completedRevision) result.url = webOrigin + view.address;
          if (view?.blocked) result.blocked = true;
        }
        return result;
      },
      async publishView(input) {
        const command = publishViewSchema.parse(input);
        // Allocation and approval share a single queue across Organizations.
        return serial(command.organizationId, () => serial("publication", async () => {
          const cells = await access(command.organizationId, undefined, command);
          const result = await cells.publishView(command);
          check();
          return result;
        }));
      },
    };
  }
  let closing: Promise<void> | undefined;
  const close = () => closing ??= delivery.close().then(() => journal.close());
  return { forAccount, readPublic: delivery.readPublic, close, [Symbol.asyncDispose]: close };
}
