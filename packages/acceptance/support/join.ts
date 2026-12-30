import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createIdentity, Unavailable, type Account, type InvitationMessage, type InvitationSummary } from "@cells/application";
import { createJoinAccounts, createJoinSessions, listenJoinWeb, openJoinConnection } from "@cells/host";
import { openMemoryInvitationEmails, openMemoryStore } from "@cells/storage/memory";
import { openSQLiteJoinStore } from "@cells/storage/sqlite";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { chromium, type Page } from "playwright";
import { screenshot } from "./browser.js";

export const matt = { did: "did:plc:fictionalmatt", handle: "matt.example.test" };
export const claraEmail = "clara@example.test";
const claraDid = "did:plc:fictionalclara";
const password = "fictional-password";

export interface JoinDriver {
  invite(email: string): Promise<void>;
  invitations(): Promise<InvitationSummary[]>;
  acceptClaraInvitation(): Promise<void>;
  claraAccount(): Promise<{ id: string; organizations: unknown[] } | undefined>;
  claraInvitationStatus(): Promise<string>;
  claraLinkIsUsable(): Promise<boolean>;
  claraSignIn(): Promise<void>;
}

async function capture(page: Page, state: string) {
  if (!process.env.CELLS_SCREENSHOTS) return;
  await page.setViewportSize({ width: 1440, height: 900 });
  await screenshot(page, `desktop-${state}`);
  await page.setViewportSize({ width: 390, height: 844 });
  await screenshot(page, `narrow-${state}`);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Join screen fits at 390px");
}

async function openPersonalInvitation(page: Page, link: string) {
  try {
    await page.goto(link);
  } catch {
    // A navigation error can include the full URL.
    throw new Error("Could not open the personal Invitation in the browser");
  }
}

export async function joinFixture(file: boolean, profile?: "mcp" | "browser") {
  const resources = new AsyncDisposableStack();
  const directory = file ? await mkdtemp(join(tmpdir(), "cells-join-")) : undefined;
  if (directory) resources.defer(() => rm(directory, { recursive: true, force: true }));
  try {
    const sqlite = directory && await openSQLiteJoinStore(join(directory, "join.sqlite"));
    if (sqlite) resources.defer(() => sqlite.close());
    const store = sqlite || openMemoryStore();
    const inbox = { messages: [] as InvitationMessage[] };
    const now = () => new Date("2026-12-29T20:00:00Z");
    let clara: { handle: string; did: string } | undefined;
    async function verify(identifier: string, suppliedPassword: string) {
      if (suppliedPassword !== password) throw new Unavailable();
      if (identifier === matt.handle) return matt;
      if (identifier === claraEmail && clara) return clara;
      throw new Unavailable();
    }
    let identity: ReturnType<typeof createIdentity>;
    let accounts: ReturnType<typeof createJoinAccounts>;
    let sessions: ReturnType<typeof createJoinSessions>;
    let web: Awaited<ReturnType<typeof listenJoinWeb>> | undefined;
    let claraInvitation: InvitationSummary | undefined;
    const origin = () => web?.origin ?? "http://127.0.0.1:4175";
    const admin = () => identity.forPrincipal(matt);
    function claraLink() {
      const link = inbox.messages.find(({ email }) => email === claraEmail)?.text.split("\n")[2];
      assert.ok(link, "A personal link reached Clara's inbox");
      return link;
    }
    function claraInvitationId() {
      assert.ok(claraInvitation);
      return claraInvitation.id;
    }

    const setup = {
      async configureAdministrator() {
        identity = createIdentity({
          store, administratorDid: matt.did, now, origin,
          emails: sqlite ? sqlite.emails : openMemoryInvitationEmails(),
          async submit(message) { inbox.messages.push(message); return "Sent"; },
        });
        accounts = createJoinAccounts(identity, {
          verify,
          async provision({ email, password: supplied, handle }) {
            assert.equal(email, claraEmail);
            assert.equal(supplied, password);
            assert.match(handle, /^clara-[a-f0-9]{8}\.test$/);
            clara = { did: claraDid, handle };
            return clara;
          },
        });
        sessions = createJoinSessions(accounts.verifyConnection, now);
        if (profile) {
          web = await listenJoinWeb(sessions, accounts, 0, profile === "mcp" ? { index: Buffer.alloc(0), assets: new Map() } : undefined);
          resources.defer(web.close);
        }
      },
      async assertEmpty() { assert.deepEqual(await admin().listInvitations(), []); },
      async inviteClara() {
        await setup.configureAdministrator();
        claraInvitation = await admin().createInvitation(claraEmail);
      },
      async claraJoined() {
        await setup.inviteClara();
        const { handle } = await accounts.inspectInvitation(claraLink());
        clara = { did: claraDid, handle };
        return (await identity.acceptInvitation(claraLink(), clara.did)).id;
      },
    };

    return {
      inbox,
      setup,
      async start(): Promise<JoinDriver> {
        if (!profile) {
          let principal: Account | undefined;
          return {
            async claraSignIn() { principal = await accounts.signIn(claraEmail, password); },
            async invite(email) { await admin().createInvitation(email); },
            invitations: admin().listInvitations,
            async acceptClaraInvitation() {
              const invitation = await accounts.inspectInvitation(claraLink());
              assert.match(invitation.handle, /\.test$/);
              principal = await accounts.acceptInvitation(claraLink(), password);
            },
            async claraAccount() {
              const account = principal && await identity.findAccount(principal.did);
              return account && { ...account, organizations: [] };
            },
            async claraInvitationStatus() { return (await admin().getInvitation(claraInvitationId())).status; },
            async claraLinkIsUsable() {
              try {
                await accounts.inspectInvitation(claraLink());
                return true;
              } catch (error) {
                if (error instanceof Unavailable) return false;
                throw error;
              }
            },
          };
        }

        async function connect() {
          const server = openJoinConnection(identity, sessions, origin);
          const client = new Client({ name: "cells-join-test", version: "0.0.0" });
          const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
          resources.defer(() => server.close());
          resources.defer(() => client.close());
          await server.connect(serverTransport);
          await client.connect(clientTransport);
          const tool = (name: string, args?: Record<string, string>) => client.callTool({ name, arguments: args });
          async function call(name: string, args?: Record<string, string>) {
            const result = await tool(name, args);
            assert.ok(!result.isError && result.structuredContent, `${name} must succeed`);
            const reply = JSON.stringify(result);
            for (const { text } of inbox.messages) {
              assert.ok(!reply.includes(new URL(text.split("\n")[2]!).hash.slice(1)), "MCP response contains an Invitation secret");
            }
            return result.structuredContent as Record<string, unknown>;
          }
          async function handoff(name: "sign_in" | "join") {
            const { url } = await call(name);
            assert.equal(typeof url, "string");
            const connection = new URL(url as string);
            assert.equal(connection.origin, origin());
            return connection;
          }
          return { call, tool, handoff };
        }

        function browserSession() {
          let cookie: string | undefined;
          async function send(path: string, body: object) {
            const headers: Record<string, string> = { Origin: origin(), "Content-Type": "application/json" };
            if (cookie) headers.Cookie = cookie;
            const response = await fetch(origin() + path, {
              headers, method: "POST", body: JSON.stringify(body),
            });
            cookie = response.headers.get("set-cookie")?.split(";")[0] ?? cookie;
            return response;
          }
          async function post(path: string, body: object) {
            const response = await send(path, body);
            assert.equal(response.status, 200, path);
            return response.json();
          }
          return { post, send };
        }

        const adminMcp = await connect();
        const participantWeb = browserSession();
        let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
        let claraPage: Page | undefined;
        let claraMcp: Awaited<ReturnType<typeof connect>> | undefined;
        let signedIn = false;

        async function newPage() {
          if (!browser) {
            browser = await chromium.launch({ executablePath: process.env.CELLS_CHROMIUM_EXECUTABLE });
            resources.defer(() => browser!.close());
          }
          const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
          page.setDefaultTimeout(8_000);
          return page;
        }

        async function signInAdmin() {
          if (signedIn) return;
          const connection = await adminMcp.handoff("sign_in");
          if (profile === "mcp") {
            const adminWeb = browserSession();
            const challenge = connection.hash.slice(1);
            const { review } = await adminWeb.post("/api/session/verify", { challenge, identifier: matt.handle, password });
            await adminWeb.post("/api/session/confirm", { challenge, review });
          } else {
            const page = await newPage();
            await page.goto(connection.href);
            async function verifyAdmin() {
              await page.getByRole("heading", { name: "Sign in to Cells" }).waitFor();
              await page.getByLabel("Handle or email").fill(matt.handle);
              await page.getByLabel("Password").fill(password);
              await page.getByRole("button", { name: "Sign in" }).click();
              await page.getByText(matt.handle, { exact: true }).waitFor();
            }
            await verifyAdmin();
            if (claraInvitation) {
              const fresh = await adminMcp.handoff("sign_in");
              await page.goto(fresh.href);
              await verifyAdmin();
            } else {
              await capture(page, "join-connection");
            }
            await page.getByRole("button", { name: "Approve connection" }).click();
            await page.getByRole("heading", { name: "Connection approved" }).waitFor();
          }
          signedIn = true;
        }

        return {
          async claraSignIn() {
            if (profile === "mcp") {
              claraMcp = await connect();
              const challenge = (await claraMcp.handoff("sign_in")).hash.slice(1);
              const { review } = await participantWeb.post("/api/session/verify", { challenge, identifier: claraEmail, password });
              await participantWeb.post("/api/session/confirm", { challenge, review });
              return;
            }
            const page = claraPage = await newPage();
            await page.goto(origin());
            await page.getByRole("heading", { name: "Sign in to Cells" }).waitFor();
            await capture(page, "join-sign-in");
            await page.getByLabel("Email", { exact: true }).fill(claraEmail);
            await page.getByLabel("Password").fill(password);
            await page.getByRole("button", { name: "Sign in" }).click();
          },
          async invite(email) { await signInAdmin(); await adminMcp.call("create_invitation", { email }); },
          async invitations() { return (await adminMcp.call("list_invitations")).invitations as InvitationSummary[]; },
          async acceptClaraInvitation() {
            const link = claraLink();
            if (profile === "mcp") {
              claraMcp = await connect();
              const connection = await claraMcp.handoff("join");
              assert.equal(connection.pathname, "/connect/join");
              const challenge = connection.hash.slice(1);
              const invitation = await participantWeb.post("/api/join/inspect", { link });
              assert.equal(invitation.email, claraEmail);
              assert.match(invitation.handle, /\.test$/);
              const account = await participantWeb.post("/api/join/accept", { link, password });
              const { review } = await participantWeb.post("/api/session/review-account", { challenge });
              assert.equal((await claraMcp.tool("get_account")).isError, true);
              await participantWeb.post("/api/session/confirm", { challenge, review });
              assert.equal((await claraMcp.call("get_account")).id, account.id);
              return;
            }
            claraPage = await newPage();
            await openPersonalInvitation(claraPage, link);
            await claraPage.getByRole("button", { name: "Continue with email" }).click();
            await claraPage.getByText("Public username", { exact: true }).waitFor();
            await capture(claraPage, "join-email");
            await claraPage.getByLabel("Password").fill(password);
            await claraPage.getByRole("button", { name: "Join Cells" }).click();
          },
          async claraAccount() {
            if (profile === "mcp") return await claraMcp!.call("get_account") as { id: string; organizations: unknown[] };
            const page = claraPage!;
            await page.getByRole("heading", { name: "No Organizations yet" }).waitFor();
            await page.getByText(/^clara-[a-f0-9]{8}\.test$/).waitFor();
            assert.equal(await page.getByRole("button", { name: /Create Organization|Create Database/ }).count(), 0);
            await capture(page, "join-account");
            return { id: await page.locator("dt").getByText("Account ID").locator("+ dd").innerText(), organizations: [] };
          },
          async claraInvitationStatus() {
            await signInAdmin();
            return (await adminMcp.call("get_invitation", { id: claraInvitationId() })).status as string;
          },
          async claraLinkIsUsable() {
            if (profile === "mcp") {
              const response = await participantWeb.send("/api/join/accept", { link: claraLink(), password });
              assert.equal(response.status, 403);
              return false;
            }
            await openPersonalInvitation(claraPage!, claraLink());
            await claraPage!.getByRole("heading", { name: "Invitation unavailable" }).waitFor();
            return false;
          },
        };
      },
      close: () => resources.disposeAsync(),
    };
  } catch (error) {
    await resources.disposeAsync();
    throw error;
  }
}
