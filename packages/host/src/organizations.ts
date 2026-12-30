import { randomUUID } from "node:crypto";
import { mkdir, lstat } from "node:fs/promises";
import { join } from "node:path";
import { commandSchema, createCells, organizationStream, querySchema, Unavailable,
  type Account, type Cells, type NamedEntity, type StreamStore } from "@cells/application";
import { openAtprotoStreamStore } from "@cells/storage/atproto";
import { openSetupStore } from "@cells/storage/sqlite";
import { loadConfig, openGroupHost, saveConfig } from "./group-host.js";
import { historyScope, origin, provision, type ServiceProof } from "./provision.js";

// Only a new, validated request can initiate provider consent.
export class ProofRequired extends Unavailable {}

export interface Groups {
  setup(file: string, name: string, did: string, proof: ServiceProof): Promise<string>;
  connect(file: string, repo: string, did: string): Promise<StreamStore>;
}

const localGroups: Groups = {
  async setup(file, name, did, proof) {
    const grant = await provision(name, did, proof);
    await saveConfig(file, grant);
    return grant.repo;
  },
  async connect(file, repo, did) {
    const grant = await loadConfig(file);
    if (grant.origin !== origin || grant.repo !== repo || grant.member !== did ||
        grant.scope !== historyScope(false).replace("authority=self", "authority=" + repo) ||
        grant.collection !== "dev.cells.event" || grant.space !== `at:space/${repo}/dev.cells.private/cells`) throw new Unavailable();
    const { atproto } = await openGroupHost(file);
    return openAtprotoStreamStore(atproto);
  },
};

export async function organizations(root: string, groups: Groups = localGroups) {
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

  function forAccount(account: Account, proof?: ServiceProof, current = () => true): Cells {
    function check() { if (!current()) throw new Unavailable(); }
    async function access(id: string, creation?: NamedEntity) {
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
      return createCells({ accountId: account.id, creatorDid: account.did, store, newId: randomUUID });
    }

    return {
      async execute(input) {
        const command = commandSchema.parse(input);
        if (command.type !== "CreateOrganization" && command.type !== "CreateDatabase") throw new Unavailable();
        const creation = command.type === "CreateOrganization";
        const id = creation ? command.id : command.organizationId;
        return serial(id, async () => {
          const cells = await access(id, creation ? command : undefined);
          const result = await cells.execute(command);
          check();
          if (creation) await journal.complete(id);
          return result;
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
        if (query.type !== "ListDatabases" && query.type !== "ListTables") throw new Unavailable();
        const result = await serial(query.organizationId, async () => (await access(query.organizationId)).query(query));
        check();
        return result;
      },
      async publishView() { throw new Unavailable(); },
    };
  }
  return { forAccount, close: journal.close, [Symbol.asyncDispose]: journal.close };
}
