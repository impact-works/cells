import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCells, createIdentity, Unavailable, type Account, type AccountCells, type SystemInvitationMessage, type SystemInvitationSummary } from "@cells/application";
import { createJoinAccounts, createJoinSessions, listenJoinWeb, openJoinConnection, type ExistingOAuth } from "@cells/host";
import { openMemorySystemInvitationEmails, openMemoryStore } from "@cells/storage/memory";
import { openSQLiteJoinStore } from "@cells/storage/sqlite";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { chromium, type Page } from "playwright";
import { browserSession, fictionalOAuth } from "./identity-provider.js";
import { screenshot } from "./browser.js";

export const matt = { did: "did:plc:fictionalmatt", handle: "matt.example.test" };
export const claraEmail = "clara@example.test";
export const bryan = { did: "did:plc:fictionalbryan", handle: "bryan.test" };
const bryanEmail = "bryan@example.test";
export const claraDid = "did:plc:fictionalclara";
const password = "fictional-password";

export interface JoinDriver {
  mattSignIn(): Promise<void>;
  mattAccount(): Promise<(Account & { organizations: unknown[] }) | undefined>;
  claraInvites(email: string): Promise<void>;
  claraInvitationRefused(): boolean;
  invite(email: string): Promise<void>;
  invitations(): Promise<SystemInvitationSummary[]>;
  acceptClaraSystemInvitation(): Promise<void>;
  claraAccount(): Promise<{ id: string; email: string; organizations: unknown[] } | undefined>;
  claraSystemInvitationStatus(): Promise<string>;
  rejectUsedClaraLink(): Promise<void>;
  claraSignIn(): Promise<void>;
  cancelBryanReview(): Promise<void>;
  acceptBryanSystemInvitation(): Promise<void>;
  bryanSystemInvitationStatus(): Promise<string>;
  passSevenDays(): void;
  reissueBryanSystemInvitation(): Promise<SystemInvitationSummary>;
  revokeBryanSystemInvitation(): Promise<void>;
  rejectOriginalBryanLink(): Promise<void>;
  bryanAccount(): Promise<{ id: string; did: string; organizations: unknown[] } | undefined>;
  bryanSignOut(): Promise<void>;
  bryanReturn(): Promise<void>;
}

export async function capture(page: Page, state: string) {
  if (!process.env.CELLS_SCREENSHOTS) return;
  await page.setViewportSize({ width: 1440, height: 900 });
  await screenshot(page, `desktop-${state}`);
  await page.setViewportSize({ width: 390, height: 844 });
  await screenshot(page, `narrow-${state}`);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Join screen fits at 390px");
}

async function openPersonalSystemInvitation(page: Page, link: string) {
  try {
    await page.goto(link);
  } catch {
    // A navigation error can include the full URL.
    throw new Error("Could not open the personal System invitation in the browser");
  }
}

export async function joinFixture(file: boolean, profile?: "mcp" | "browser", oauth?: ExistingOAuth) {
  const resources = new AsyncDisposableStack();
  const directory = file ? await mkdtemp(join(tmpdir(), "cells-join-")) : undefined;
  if (directory) resources.defer(() => rm(directory, { recursive: true, force: true }));
  try {
    const sqlite = directory && await openSQLiteJoinStore(join(directory, "join.sqlite"));
    if (sqlite) resources.defer(() => sqlite.close());
    const store = sqlite || openMemoryStore();
    let cells: AccountCells | undefined;
    const inbox = { messages: [] as SystemInvitationMessage[] };
    let time = Date.parse("2026-12-29T20:00:00Z");
    const now = () => new Date(time);
    function passSevenDays() { time += 7 * 24 * 60 * 60 * 1000; }
    let clara: { handle: string; did: string } | undefined;
    async function verify(identifier: string, suppliedPassword: string) {
      if (suppliedPassword !== password) throw new Unavailable();
      if (identifier === claraEmail && clara) return clara;
      throw new Unavailable();
    }
    let identity: ReturnType<typeof createIdentity>;
    let accounts: ReturnType<typeof createJoinAccounts>;
    let sessions: ReturnType<typeof createJoinSessions>;
    let web: Awaited<ReturnType<typeof listenJoinWeb>> | undefined;
    let claraSystemInvitation: SystemInvitationSummary | undefined;
    let bryanSystemInvitation: SystemInvitationSummary;
    const origin = () => web?.origin ?? "http://127.0.0.1:4175";
    const admin = () => identity.forPrincipal(matt);
    function personalLink(recipient: string, issue: "original" | "current" = "current") {
      const matches = inbox.messages.filter(({ email }) => email === recipient);
      const link = (issue === "original" ? matches[0] : matches.at(-1))?.text.split("\n")[2];
      assert.ok(link, "A personal link reached the test inbox");
      return link;
    }
    const claraLink = () => personalLink(claraEmail);
    const bryanLink = () => personalLink(bryanEmail);
    function claraSystemInvitationId() {
      assert.ok(claraSystemInvitation);
      return claraSystemInvitation.id;
    }

    const setup = {
      async configureSystemOperator() {
        if (identity) return;
        identity = createIdentity({
          store, operatorDid: matt.did, now, origin,
          emails: sqlite ? sqlite.emails : openMemorySystemInvitationEmails(),
          async submit(message) { inbox.messages.push(message); return "Sent"; },
        });
        accounts = createJoinAccounts(identity, {
          verify, oauth: oauth ?? fictionalOAuth(origin, matt, bryan),
          async provision({ email, password: supplied, handle }) {
            assert.equal(email, claraEmail);
            assert.equal(supplied, password);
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
      async assertEmpty() {
        assert.equal(await identity.findAccount(matt.did), undefined);
        assert.deepEqual(await admin().listSystemInvitations(), []);
        assert.deepEqual(inbox.messages, []);
      },
      async inviteClara() {
        await setup.configureSystemOperator();
        claraSystemInvitation = await admin().createSystemInvitation(claraEmail);
      },
      async inviteBryan() {
        await setup.configureSystemOperator();
        bryanSystemInvitation = await admin().createSystemInvitation(bryanEmail);
      },
      async claraJoined() {
        await setup.inviteClara();
        clara = { did: claraDid, handle: "legacy-clara.test" };
        return (await identity.acceptSystemInvitation(claraLink(), clara.did)).id;
      },
      async claraAdministersWildflower() {
        const history = openMemoryStore();
        cells = account => createCells({ accountId: account.id, creatorDid: account.did, store: history, newId: randomUUID });
        const id = await setup.claraJoined();
        await cells({ id, did: claraDid }, () => true).execute({ type: "CreateOrganization", id: randomUUID(), name: "Wildflower" });
      },
    };

    return {
      inbox,
      origin,
      setup,
      async start(): Promise<JoinDriver> {
        let invitationRefused = false;
        const claraInvitationRefused = () => invitationRefused;
        if (!profile) {
          let mattPrincipal: { did: string } | undefined;
          let principal: Account | undefined;
          let emailAccount: Awaited<ReturnType<typeof accounts.signIn>> | undefined;
          const browser = "bryan-browser";
          async function authenticateBryan(purpose: { kind: "join"; link: string } | { kind: "return" }) {
            const url = await accounts.existing.start(browser, purpose, { handle: bryan.handle });
            await accounts.existing.callback(browser, url.searchParams);
          }
          async function reviewBryan() {
            await authenticateBryan({ kind: "join", link: bryanLink() });
            const review = accounts.existing.review(browser);
            assert.equal(review.handle, bryan.handle);
            return review.review;
          }
          return {
            async mattSignIn() {
              const token = "matt-browser";
              const url = await accounts.existing.start(token, { kind: "connection", challenge: "matt-connection" }, { handle: matt.handle });
              await accounts.existing.callback(token, url.searchParams);
              const result = await accounts.existing.confirm(token, accounts.existing.review(token).review);
              assert.equal(result.kind, "connection");
              mattPrincipal = result.principal;
            },
            async mattAccount() {
              const account = mattPrincipal && await identity.findAccount(mattPrincipal.did);
              return account && { ...account, organizations: [] };
            },
            async claraInvites(email) {
              const account = await accounts.signIn(claraEmail, password);
              try {
                await identity.forPrincipal(account).createSystemInvitation(email);
              } catch (error) {
                if (!(error instanceof Unavailable)) throw error;
                invitationRefused = true;
              }
            },
            claraInvitationRefused,
            passSevenDays,
            async reissueBryanSystemInvitation() { return admin().reissueSystemInvitation(bryanSystemInvitation.id); },
            async revokeBryanSystemInvitation() { await admin().revokeSystemInvitation(bryanSystemInvitation.id); },
            async rejectOriginalBryanLink() {
              await assert.rejects(identity.acceptSystemInvitation(personalLink(bryanEmail, "original"), bryan.did), Unavailable);
            },
            async cancelBryanReview() {
              accounts.existing.cancel(browser, await reviewBryan());
            },
            async acceptBryanSystemInvitation() {
              const result = await accounts.existing.confirm(browser, await reviewBryan());
              assert.equal(result.kind, "join");
              principal = result.account;
            },
            async bryanSystemInvitationStatus() { return (await admin().getSystemInvitation(bryanSystemInvitation.id)).status; },
            async bryanAccount() {
              const account = principal && await identity.findAccount(principal.did);
              return account && { ...account, organizations: [] };
            },
            async bryanSignOut() { principal = undefined; },
            async bryanReturn() {
              principal = undefined;
              await authenticateBryan({ kind: "return" });
              const result = await accounts.existing.confirm(browser, accounts.existing.review(browser).review);
              assert.equal(result.kind, "return");
              principal = result.account;
            },
            async claraSignIn() { emailAccount = await accounts.signIn(claraEmail, password); },
            async invite(email) { await identity.forPrincipal(mattPrincipal).createSystemInvitation(email); },
            invitations: admin().listSystemInvitations,
            async acceptClaraSystemInvitation() {
              const invitation = await accounts.inspectSystemInvitation(claraLink());
              assert.deepEqual(invitation, { email: claraEmail });
              emailAccount = await accounts.acceptSystemInvitation(claraLink(), password);
            },
            async claraAccount() {
              return emailAccount;
            },
            async claraSystemInvitationStatus() { return (await admin().getSystemInvitation(claraSystemInvitationId())).status; },
            async rejectUsedClaraLink() {
              await assert.rejects(accounts.inspectSystemInvitation(claraLink()), Unavailable);
            },
          };
        }

        async function connect() {
          const server = openJoinConnection(identity, sessions, origin, cells);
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
              assert.ok(!reply.includes(new URL(text.split("\n")[2]!).hash.slice(1)), "MCP response contains a System invitation secret");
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
          async function confirmAccount(web: ReturnType<typeof browserSession>, challenge: string, review: string) {
            assert.equal((await tool("get_account")).isError, true);
            await web.post("/api/session/confirm", { challenge, review });
          }
          return { call, tool, handoff, confirmAccount };
        }

        const adminMcp = await connect();
        const participantWeb = browserSession(origin);
        const bryanWeb = browserSession(origin);
        let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
        let claraPage: Page | undefined;
        let claraMcp: Awaited<ReturnType<typeof connect>> | undefined;
        let bryanPage: Page | undefined;
        let bryanMcp: Awaited<ReturnType<typeof connect>> | undefined;
        let signedIn = false;

        async function newPage() {
          if (!browser) {
            browser = await chromium.launch({ executablePath: process.env.CELLS_CHROMIUM_EXECUTABLE });
            resources.defer(() => browser!.close());
          }
          const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
          const page = await context.newPage();
          page.setDefaultTimeout(8_000);
          return page;
        }

        async function signInAdmin() {
          if (signedIn) return;
          const connection = await adminMcp.handoff("sign_in");
          if (profile === "mcp") {
            const adminWeb = browserSession(origin);
            const challenge = connection.hash.slice(1);
            const approval = await adminWeb.reviewIdentity({ kind: "connection", challenge, handle: matt.handle });
            assert.deepEqual(approval, { ...matt, kind: "connection", review: approval.review });
            assert.equal((await adminMcp.tool("list_system_invitations")).isError, true);
            await adminWeb.post("/api/identity/confirm", { review: approval.review });
          } else {
            const page = await newPage();
            await page.goto(connection.href);
            async function verifyAdmin() {
              await enterHandle(page, matt.handle);
              await page.getByRole("heading", { name: "Approve assistant connection?" }).waitFor();
              await page.getByText(matt.handle, { exact: true }).waitFor();
              await page.getByText(matt.did, { exact: true }).waitFor();
            }
            await verifyAdmin();
            if (claraSystemInvitation) {
              const fresh = await adminMcp.handoff("sign_in");
              await page.goto(fresh.href);
              await verifyAdmin();
            } else {
              await capture(page, "join-connection");
            }
            assert.equal((await adminMcp.tool("list_system_invitations")).isError, true);
            await page.getByRole("button", { name: "Approve connection" }).click();
            await page.getByRole("heading", { name: "Connection approved" }).waitFor();
          }
          signedIn = true;
        }

        async function assertClaraOnPage(page: Page) {
          await page.getByText(claraEmail, { exact: true }).waitFor();
          const body = (await page.locator("main").innerText()).replaceAll(claraEmail, "");
          assert.doesNotMatch(body, /Public username|did:|\b[a-z0-9-]+\.test\b/i);
        }

        async function approveClara(page: Page, state: string) {
          await page.getByRole("heading", { name: "Approve assistant connection?" }).waitFor();
          await capture(page, state);
          await assertClaraOnPage(page);
          assert.equal((await claraMcp!.tool("get_account")).isError, true);
          await page.getByRole("button", { name: "Approve connection" }).click();
          await page.getByRole("heading", { name: "Connection approved" }).waitFor();
        }

        async function enterHandle(page: Page, handle: string) {
          await page.getByRole("button", { name: "Continue with an existing AT Protocol account" }).click();
          await page.getByRole("heading", { name: "Sign in with an existing account" }).waitFor();
          if (handle === bryan.handle) await capture(page, "existing-account");
          await page.getByLabel("Handle", { exact: true }).fill(handle);
          await page.getByRole("button", { name: "Continue with handle" }).click();
        }

        async function identifyBryanOnPage(page: Page) {
          await page.getByRole("button", { name: "Continue with an existing AT Protocol account" }).waitFor();
          assert.ok(!(await page.locator("main").innerText()).includes(bryanEmail));
          await enterHandle(page, bryan.handle);
          await page.getByText(bryan.handle, { exact: true }).waitFor();
          await page.getByText(bryan.did, { exact: true }).waitFor();
          assert.ok(!(await page.locator("main").innerText()).includes(bryanEmail));
        }

        async function reviewBryanViaHttp(purpose: { kind: "join"; link: string; challenge?: string } | { kind: "connection"; challenge: string }) {
          const review = await bryanWeb.reviewIdentity({ ...purpose, handle: bryan.handle });
          assert.deepEqual(review, { ...bryan, kind: purpose.kind, review: review.review });
          return review.review as string;
        }

        async function openAssistantSystemInvitation(page: Page, connection: URL, link: string) {
          await page.goto(connection.href);
          await page.getByLabel("System invitation link").fill(link);
          await page.getByRole("button", { name: "Open System invitation" }).click();
        }

        async function bryanSignOut() {
          if (profile === "mcp") {
            await bryanMcp!.call("sign_out");
            assert.equal((await bryanMcp!.tool("get_account")).isError, true);
            await bryanWeb.post("/api/session/sign-out", {});
            return;
          }
          const page = bryanPage!;
          await page.getByRole("button", { name: "Sign out" }).click();
          await page.getByRole("heading", { name: "Sign in to Cells" }).waitFor();
          await page.reload();
          await page.getByRole("heading", { name: "Sign in to Cells" }).waitFor();
        }

        return {
          mattSignIn: signInAdmin,
          async mattAccount() { return await adminMcp.call("get_account") as Account & { organizations: unknown[] }; },
          async claraInvites(email) {
            const assistant = await connect();
            const connection = await assistant.handoff("sign_in");
            const challenge = connection.hash.slice(1);
            const { review } = await participantWeb.post("/api/session/verify", { challenge, identifier: claraEmail, password });
            await assistant.confirmAccount(participantWeb, challenge, review);
            const account = await assistant.call("get_account");
            assert.deepEqual((account.organizations as { name: string }[]).map(({ name }) => name), ["Wildflower"]);
            invitationRefused = (await assistant.tool("create_system_invitation", { email })).isError === true;
          },
          claraInvitationRefused,
          passSevenDays,
          async reissueBryanSystemInvitation() {
            await signInAdmin();
            return await adminMcp.call("reissue_system_invitation", { id: bryanSystemInvitation.id }) as unknown as SystemInvitationSummary;
          },
          async revokeBryanSystemInvitation() {
            await signInAdmin();
            await adminMcp.call("revoke_system_invitation", { id: bryanSystemInvitation.id });
          },
          async rejectOriginalBryanLink() {
            const link = personalLink(bryanEmail, "original");
            if (profile === "mcp") {
              const response = await bryanWeb.send("/api/identity/start", {
                kind: "join", link, handle: bryan.handle,
              });
              assert.equal(response.status, 403);
              return;
            }
            const page = bryanPage ??= await newPage();
            await openPersonalSystemInvitation(page, link);
            await page.getByRole("heading", { name: "System invitation unavailable" }).waitFor();
            await capture(page, "invalid-invitation");
          },
          bryanSignOut,
          async cancelBryanReview() {
            if (profile === "mcp") {
              const review = await reviewBryanViaHttp({ kind: "join", link: bryanLink() });
              await bryanWeb.post("/api/identity/cancel", { review });
              return;
            }
            const page = bryanPage ??= await newPage();
            await openPersonalSystemInvitation(page, bryanLink());
            await identifyBryanOnPage(page);
            await capture(page, "existing-join-review");
            await page.getByRole("button", { name: "Cancel" }).click();
            await page.getByRole("heading", { name: "Sign in to Cells" }).waitFor();
          },
          async acceptBryanSystemInvitation() {
            bryanMcp = await connect();
            const handoff = await bryanMcp.handoff("join");
            if (profile === "mcp") {
              const review = await reviewBryanViaHttp({ kind: "join", link: bryanLink(), challenge: handoff.hash.slice(1) });
              const { challenge } = await bryanWeb.post("/api/identity/confirm", { review });
              const connection = await bryanWeb.post("/api/session/review-account", { challenge });
              await bryanMcp.confirmAccount(bryanWeb, challenge, connection.review);
              return;
            }
            const page = bryanPage ??= await newPage();
            await openAssistantSystemInvitation(page, handoff, bryanLink());
            await identifyBryanOnPage(page);
            await page.getByRole("button", { name: "Join Cells" }).click();
            await page.getByRole("heading", { name: "Approve assistant connection?" }).waitFor();
            assert.equal((await bryanMcp.tool("get_account")).isError, true);
            await capture(page, "existing-connection-review");
            await page.getByRole("button", { name: "Approve connection" }).click();
            await page.getByRole("link", { name: "Open Cells" }).click();
          },
          async bryanSystemInvitationStatus() {
            await signInAdmin();
            return (await adminMcp.call("get_system_invitation", { id: bryanSystemInvitation.id })).status as string;
          },
          async bryanAccount() {
            if (profile === "mcp") {
              const account = await bryanMcp!.call("get_account");
              assert.ok(!("email" in account));
              return account as { id: string; did: string; organizations: unknown[] };
            }
            const page = bryanPage!;
            await page.getByRole("heading", { name: "No Organizations yet" }).waitFor();
            await page.getByText(bryan.handle, { exact: true }).waitFor();
            const id = await page.locator("dt").getByText("Account ID").locator("+ dd").innerText();
            const response = await page.request.get(origin() + "/api/account");
            const { account } = await response.json();
            assert.equal(account.id, id);
            assert.ok(!("email" in account));
            return account;
          },
          async bryanReturn() {
            await bryanSignOut();
            if (profile === "mcp") {
              const challenge = (await bryanMcp!.handoff("sign_in")).hash.slice(1);
              const review = await reviewBryanViaHttp({ kind: "connection", challenge });
              await bryanWeb.post("/api/identity/confirm", { review });
              return;
            }
            const page = bryanPage!;
            await identifyBryanOnPage(page);
            await capture(page, "existing-return-review");
            await page.getByRole("button", { name: "Sign in", exact: true }).click();
          },
          async claraSignIn() {
            if (profile === "mcp") {
              claraMcp = await connect();
              const challenge = (await claraMcp.handoff("sign_in")).hash.slice(1);
              const approval = await participantWeb.post("/api/session/verify", { challenge, identifier: claraEmail, password });
              assert.deepEqual(approval, { email: claraEmail, review: approval.review });
              await claraMcp.confirmAccount(participantWeb, challenge, approval.review);
              return;
            }
            const page = claraPage = await newPage();
            if (oauth) {
              claraMcp = await connect();
              const connection = await claraMcp.handoff("sign_in");
              await page.goto(connection.href);
              await page.getByLabel("Email", { exact: true }).fill(claraEmail);
              await page.getByRole("button", { name: "Continue with an existing AT Protocol account" }).waitFor();
              await page.getByLabel("Password").fill(password);
              await page.getByRole("button", { name: "Sign in" }).click();
              await approveClara(page, "return-email-approval");
              return;
            }
            await page.goto(origin());
            await page.getByRole("heading", { name: "Sign in to Cells" }).waitFor();
            await page.getByLabel("Email", { exact: true }).fill(claraEmail);
            await capture(page, "join-sign-in");
            await page.getByLabel("Password").fill(password);
            await page.getByRole("button", { name: "Sign in" }).click();
          },
          async invite(email) { await signInAdmin(); await adminMcp.call("create_system_invitation", { email }); },
          async invitations() {
            await signInAdmin();
            return (await adminMcp.call("list_system_invitations")).invitations as SystemInvitationSummary[];
          },
          async acceptClaraSystemInvitation() {
            const link = claraLink();
            claraMcp = await connect();
            const connection = await claraMcp.handoff("join");
            assert.equal(connection.pathname, "/connect/join");
            if (profile === "mcp") {
              const challenge = connection.hash.slice(1);
              await participantWeb.post("/api/join/inspect", { link });
              const invitation = await participantWeb.post("/api/join/email", { link });
              assert.deepEqual(invitation, { email: claraEmail });
              const account = await participantWeb.post("/api/join/accept", { link, password });
              const approval = await participantWeb.post("/api/session/review-account", { challenge });
              assert.deepEqual(approval, { email: claraEmail, review: approval.review });
              await claraMcp.confirmAccount(participantWeb, challenge, approval.review);
              assert.equal((await claraMcp.call("get_account")).id, account.id);
              return;
            }
            claraPage = await newPage();
            await openAssistantSystemInvitation(claraPage, connection, link);
            await claraPage.getByRole("button", { name: "Continue with email" }).click();
            const input = claraPage.getByLabel("Password", { exact: true });
            await input.waitFor();
            await capture(claraPage, "join-email");
            await assertClaraOnPage(claraPage);
            await input.fill(password);
            await claraPage.getByRole("button", { name: "Join Cells" }).click();
            await approveClara(claraPage, "join-email-approval");
            await claraPage.getByRole("link", { name: "Open Cells" }).click();
          },
          async claraAccount() {
            let assistantAccount;
            if (claraMcp) {
              const account = await claraMcp.call("get_account");
              assert.deepEqual(account, { id: account.id, email: claraEmail, organizations: [] });
              assistantAccount = account as { id: string; email: string; organizations: unknown[] };
              if (profile === "mcp" || oauth) return assistantAccount;
            }
            const page = claraPage!;
            await page.getByRole("heading", { name: "No Organizations yet" }).waitFor();
            await assertClaraOnPage(page);
            assert.equal(await page.getByRole("button", { name: /Create Organization|Create Database/ }).count(), 0);
            await capture(page, "join-account");
            const id = await page.locator("dt").getByText("Account ID").locator("+ dd").innerText();
            if (assistantAccount) assert.equal(assistantAccount.id, id);
            return { id, email: claraEmail, organizations: [] };
          },
          async claraSystemInvitationStatus() {
            await signInAdmin();
            return (await adminMcp.call("get_system_invitation", { id: claraSystemInvitationId() })).status as string;
          },
          async rejectUsedClaraLink() {
            if (profile === "mcp") {
              const response = await participantWeb.send("/api/join/accept", { link: claraLink(), password });
              assert.equal(response.status, 403);
              return;
            }
            await openPersonalSystemInvitation(claraPage!, claraLink());
            await claraPage!.getByRole("heading", { name: "System invitation unavailable" }).waitFor();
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
