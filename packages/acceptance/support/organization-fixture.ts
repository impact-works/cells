import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createIdentity, inspectOrganization, Unavailable, type Account, type AccountCells, type DatabasePath } from "@cells/application";
import { createJoinAccounts, createJoinSessions, listenJoinWeb, openJoinConnection } from "@cells/host";
import { organizations, type Groups } from "../../host/src/organizations.js";
import { openMemorySystemInvitationEmails, openMemoryStore } from "@cells/storage/memory";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { chromium, type Page } from "playwright";
import { browserSession, fictionalOAuth } from "./identity-provider.js";
import { matt, bryan, claraEmail } from "./join.js";

const people = { Clara: { handle: "opaque.test", did: "did:plc:clara" }, Bryan: bryan, Matt: matt };
type Person = keyof typeof people;
const password = "fictional-password";

export async function organizationFixture(profile?: "browser" | "mcp") {
  const resources = new AsyncDisposableStack();
  const root = await mkdtemp(tmpdir() + "/cells-organization-");
  resources.defer(() => rm(root, { recursive: true, force: true }));
  const history = openMemoryStore();
  let founder = "";
  let failure = false;
  const groups: Groups = {
    async setup(_, __, did) {
      founder = did;
      if (failure) throw Error("Space unavailable");
      return "private";
    },
    async connect(_, __, did) {
      if (did !== founder) throw new Unavailable();
      return history;
    },
  };
  let service = await organizations(root, groups);
  let stopped = false;
  resources.defer(async () => { if (!stopped) await service.close(); });
  const cells: AccountCells = (account, current) => service.forAccount(account, async () => "proof", current);
  const now = () => new Date();
  let link = "";
  const identity = createIdentity({ store: openMemoryStore(), emails: openMemorySystemInvitationEmails(), operatorDid: matt.did,
    now, origin: () => "http://127.0.0.1:4175",
    async submit(message) { link = message.text.split("\n")[2]!; return "Sent"; } });
  let person: Person | undefined;
  let account: Account | undefined;
  const setup = {
    async signIn(who: Person) {
      person = who;
      if (who === "Matt") account = await identity.signIn(matt.did);
      else {
        await identity.forPrincipal(matt).createSystemInvitation(who.toLowerCase() + "@example.test");
        account = await identity.acceptSystemInvitation(link, people[who].did);
      }
      return account;
    },
    fail() { failure = true; },
    async create(name: string, database: string) {
      const author = await setup.signIn("Clara");
      const app = cells(author, () => true);
      const path = { organizationId: randomUUID(), databaseId: randomUUID() };
      await app.execute({ type: "CreateOrganization", id: path.organizationId, name });
      await app.execute({ type: "CreateDatabase", id: path.databaseId, name: database, organizationId: path.organizationId });
      return { author, path };
    },
    signOut() { person = undefined; account = undefined; },
    async stop() { await service.close(); stopped = true; },
    async restart() { await setup.stop(); service = await organizations(root, groups); stopped = false; },
    fresh() { assert.ok(stopped); assert.equal(account, undefined); },
  };

  async function start() {
    let page: Page | undefined;
    let client: Client | undefined;
    let origin = "";
    const accounts = createJoinAccounts(identity, {
      oauth: fictionalOAuth(() => origin, bryan, matt),
      async verify(email, supplied) {
        if (email !== claraEmail || supplied !== password) throw new Unavailable();
        return people.Clara;
      },
    });
    let signedIn: Account | undefined;
    async function call(name: string, args: Record<string, string> = {}) {
      const result = await client!.callTool({ name, arguments: args });
      if (result.isError) {
        if (name === "create_organization" && failure) {
          assert.deepEqual(result.content, [{ type: "text", text: "Couldn’t finish setting up the Organization." }]);
        }
        throw new Unavailable();
      }
      return result.structuredContent as Record<string, unknown>;
    }
    if (!stopped && profile) {
      const sessions = createJoinSessions(accounts.verifyConnection, now);
      // MCP approves through the HTTP API before the UI has been built.
      const frontend = profile === "mcp" ? { index: Buffer.alloc(0), assets: new Map() } : undefined;
      const web = await listenJoinWeb(sessions, accounts, 0, frontend, cells);
      resources.defer(web.close);
      origin = web.origin;
      if (profile === "browser") {
        const browser = await chromium.launch({ executablePath: process.env.CELLS_CHROMIUM_EXECUTABLE });
        resources.defer(() => browser.close());
        page = await browser.newPage();
        page.setDefaultTimeout(6000);
      } else {
        const server = openJoinConnection(identity, sessions, () => origin, cells);
        const [a, b] = InMemoryTransport.createLinkedPair();
        client = new Client({ name: "organizations", version: "1" });
        resources.defer(() => server.close());
        resources.defer(() => client!.close());
        await server.connect(b);
        await client.connect(a);
      }
    }
    async function signIn(who: Person) {
      const identifier = who === "Clara" ? claraEmail : people[who].handle;
      if (page) {
        await page.goto(origin);
        if (who === "Clara") {
          await page.getByLabel("Email").fill(identifier);
          await page.getByLabel("Password").fill(password);
        } else {
          await page.getByText("Continue with an existing AT Protocol account").click();
          await page.getByLabel("Handle", { exact: true }).fill(identifier);
          await page.getByRole("button", { name: "Continue with handle" }).click();
          await page.getByText(identifier, { exact: true }).waitFor();
        }
        await page.getByRole("button", { name: "Sign in" }).click();
        await page.getByRole("button", { name: "Sign out" }).waitFor();
      } else if (client) {
        const challenge = new URL(String((await call("sign_in")).url)).hash.slice(1);
        const browser = browserSession(() => origin);
        if (who === "Clara") {
          const { review } = await browser.post("/api/session/verify", { identifier, password, challenge });
          await browser.post("/api/session/confirm", { review, challenge });
        } else {
          const { review } = await browser.reviewIdentity({ kind: "connection", challenge, handle: identifier });
          await browser.post("/api/identity/confirm", { review });
        }
      } else {
        signedIn = who === "Clara" ? await accounts.signIn(identifier, password) : await identity.signIn(people[who].did);
        assert.ok(signedIn);
      }
    }
    if (person && !stopped) await signIn(person);
    const direct = () => cells(signedIn!, () => !!signedIn);
    return {
      signIn,
      async returnAs(who: Person) {
        if (page) await page.getByRole("button", { name: "Sign out" }).click();
        if (client) await call("sign_out");
        signedIn = undefined;
        await signIn(who);
      },
      async create(name: string, fail = false) {
        if (page) {
          await page.getByRole("button", { name: "Create Organization" }).click();
          const form = page.getByRole("dialog");
          assert.equal(await form.locator("input").count(), 1);
          await form.getByLabel("Name").fill(name);
          await form.getByRole("button", { name: "Create" }).click();
          if (fail) {
            await form.getByRole("alert").getByText(/finish setting up/).waitFor();
            await form.getByText("Cancel").click();
            throw new Unavailable();
          }
          await page.getByRole("heading", { name }).waitFor();
          return new URL(page.url()).pathname.split("/")[2]!;
        }
        const id = randomUUID();
        const result = client ? await call("create_organization", { id, name }) :
          await direct().execute({ type: "CreateOrganization", id, name });
        assert.deepEqual(result, { id });
        return id;
      },
      async list() {
        if (page) {
          await page.getByRole("button", { name: "Create Organization" }).waitFor();
          return page.locator('nav[aria-label="Organizations"] a').evaluateAll(links =>
            links.map(a => ({ id: a.getAttribute("href")!.split("/")[2], name: a.textContent?.trim() })));
        }
        if (client) return (await call("list_organizations")).organizations;
        const response = await direct().query({ type: "ListOrganizations" });
        assert.equal(response.type, "ListOrganizations");
        return response.organizations;
      },
      async checkAdministrator(who: Person) {
        assert.equal(founder, people[who].did);
      },
      async checkNoDatabases(id: string) {
        if (page) return page.getByText("No Databases yet").waitFor();
        if (client) return assert.deepEqual((await call("list_databases", { organizationId: id })).databases, []);
        assert.deepEqual(await direct().query({ type: "ListDatabases", organizationId: id }), { type: "ListDatabases", databases: [] });
      },
      async open(path: DatabasePath, name: string, denied = false) {
        if (page) {
          const url = origin + "/organizations/" + path.organizationId + "/databases/" + path.databaseId;
          if (denied) {
            await page.goto(url);
            await page.getByText("Database unavailable").waitFor();
            await page.goto(origin);
            throw new Unavailable();
          }
          await page.getByRole("link", { name }).click();
          await page.getByText("No Tables yet").waitFor();
          assert.equal(page.url(), url);
          return;
        }
        const result = client ? await call("list_tables", { ...path }) : await direct().query({ type: "ListTables", ...path });
        assert.deepEqual(result, { type: "ListTables", databaseName: name, tables: [] });
      },
      readIndependently() { assert.ok(stopped); return inspectOrganization(history); },
    };
  }
  return { setup, start, close: () => resources.disposeAsync() };
}
