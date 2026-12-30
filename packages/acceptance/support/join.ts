import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createIdentity, Unavailable, type Account, type InvitationMessage, type InvitationSummary } from "@cells/application";
import { createJoinAccounts, createJoinSessions, listenJoinWeb, openJoinConnection, type ExistingOAuth } from "@cells/host";
import { openMemoryInvitationEmails, openMemoryStore } from "@cells/storage/memory";
import { openSQLiteJoinStore } from "@cells/storage/sqlite";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { chromium, type Page } from "playwright";
import { screenshot } from "./browser.js";

export const matt = { did: "did:plc:fictionalmatt", handle: "matt.example.test" };
export const claraEmail = "clara@example.test";
export const bryan = { did: "did:plc:fictionalbryan", handle: "bryan.test" };
const bryanEmail = "bryan@example.test";
const bryanPassword = "cells-demo-bryan";
const claraDid = "did:plc:fictionalclara";
const password = "fictional-password";

export interface JoinDriver {
  invite(email: string): Promise<void>;
  invitations(): Promise<InvitationSummary[]>;
  acceptClaraInvitation(): Promise<void>;
  claraAccount(): Promise<{ id: string; email: string; organizations: unknown[] } | undefined>;
  claraInvitationStatus(): Promise<string>;
  claraLinkIsUsable(): Promise<boolean>;
  claraSignIn(): Promise<void>;
  cancelBryanReview(): Promise<void>;
  acceptBryanInvitation(): Promise<void>;
  bryanInvitationStatus(): Promise<string>;
  passSevenDays(): void;
  reissueBryanInvitation(): Promise<InvitationSummary>;
  revokeBryanInvitation(): Promise<void>;
  rejectOriginalBryanLink(): Promise<void>;
  bryanAccount(): Promise<{ id: string; did: string; organizations: unknown[] } | undefined>;
  bryanSignOut(): Promise<void>;
  bryanReturn(): Promise<void>;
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

export async function joinFixture(file: boolean, profile?: "mcp" | "browser", oauth?: ExistingOAuth) {
  const resources = new AsyncDisposableStack();
  const directory = file ? await mkdtemp(join(tmpdir(), "cells-join-")) : undefined;
  if (directory) resources.defer(() => rm(directory, { recursive: true, force: true }));
  try {
    const sqlite = directory && await openSQLiteJoinStore(join(directory, "join.sqlite"));
    if (sqlite) resources.defer(() => sqlite.close());
    const store = sqlite || openMemoryStore();
    const inbox = { messages: [] as InvitationMessage[] };
    let time = Date.parse("2026-12-29T20:00:00Z");
    const now = () => new Date(time);
    function passSevenDays() { time += 7 * 24 * 60 * 60 * 1000; }
    let clara: { handle: string; did: string } | undefined;
    async function verify(identifier: string, suppliedPassword: string) {
      if (identifier === bryan.handle && suppliedPassword === bryanPassword) return bryan;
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
    let bryanInvitation: InvitationSummary;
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
    function claraInvitationId() {
      assert.ok(claraInvitation);
      return claraInvitation.id;
    }

    const setup = {
      async configureAdministrator() {
        if (identity) return;
        identity = createIdentity({
          store, administratorDid: matt.did, now, origin,
          emails: sqlite ? sqlite.emails : openMemoryInvitationEmails(),
          async submit(message) { inbox.messages.push(message); return "Sent"; },
        });
        accounts = createJoinAccounts(identity, {
          verify, oauth,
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
      async assertEmpty() { assert.deepEqual(await admin().listInvitations(), []); },
      async inviteClara() {
        await setup.configureAdministrator();
        claraInvitation = await admin().createInvitation(claraEmail);
      },
      async inviteBryan() {
        await setup.configureAdministrator();
        bryanInvitation = await admin().createInvitation(bryanEmail);
      },
      async claraJoined() {
        await setup.inviteClara();
        clara = { did: claraDid, handle: "legacy-clara.test" };
        return (await identity.acceptInvitation(claraLink(), clara.did)).id;
      },
    };

    return {
      inbox,
      setup,
      async start(): Promise<JoinDriver> {
        if (!profile) {
          let principal: Account | undefined;
          let emailAccount: Awaited<ReturnType<typeof accounts.signIn>> | undefined;
          const browser = "bryan-browser";
          const credentials = { handle: bryan.handle, password: bryanPassword };
          async function reviewBryan() {
            await accounts.existing.start(browser, { kind: "join", link: bryanLink() }, credentials);
            assert.equal(accounts.existing.review(browser).handle, bryan.handle);
          }
          return {
            passSevenDays,
            async reissueBryanInvitation() { return admin().reissueInvitation(bryanInvitation.id); },
            async revokeBryanInvitation() { await admin().revokeInvitation(bryanInvitation.id); },
            async rejectOriginalBryanLink() {
              await assert.rejects(identity.acceptInvitation(personalLink(bryanEmail, "original"), bryan.did), Unavailable);
            },
            async cancelBryanReview() {
              await reviewBryan();
              accounts.existing.cancel(browser, accounts.existing.review(browser).review);
            },
            async acceptBryanInvitation() {
              await reviewBryan();
              const result = await accounts.existing.confirm(browser, accounts.existing.review(browser).review);
              assert.equal(result.kind, "join");
              principal = result.account;
            },
            async bryanInvitationStatus() { return (await admin().getInvitation(bryanInvitation.id)).status; },
            async bryanAccount() {
              const account = principal && await identity.findAccount(principal.did);
              return account && { ...account, organizations: [] };
            },
            async bryanSignOut() { principal = undefined; },
            async bryanReturn() {
              principal = undefined;
              await accounts.existing.start(browser, { kind: "return" }, credentials);
              const result = await accounts.existing.confirm(browser, accounts.existing.review(browser).review);
              assert.equal(result.kind, "return");
              principal = result.account;
            },
            async claraSignIn() { emailAccount = await accounts.signIn(claraEmail, password); },
            async invite(email) { await admin().createInvitation(email); },
            invitations: admin().listInvitations,
            async acceptClaraInvitation() {
              const invitation = await accounts.inspectInvitation(claraLink());
              assert.deepEqual(invitation, { email: claraEmail });
              emailAccount = await accounts.acceptInvitation(claraLink(), password);
            },
            async claraAccount() {
              return emailAccount;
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
          const cookies = new Map<string, string>();
          async function send(path: string, body: object) {
            const headers: Record<string, string> = { Origin: origin(), "Content-Type": "application/json" };
            headers.Cookie = [...cookies.values()].join("; ");
            const response = await fetch(origin() + path, {
              headers, method: "POST", body: JSON.stringify(body),
            });
            for (const header of response.headers.getSetCookie()) {
              const pair = header.split(";")[0]!;
              cookies.set(pair.split("=")[0]!, pair);
            }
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
        const bryanWeb = browserSession();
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
            const adminWeb = browserSession();
            const challenge = connection.hash.slice(1);
            const approval = await adminWeb.post("/api/session/verify", { challenge, identifier: matt.handle, password });
            assert.deepEqual(approval, { ...matt, review: approval.review });
            assert.equal((await adminMcp.tool("list_invitations")).isError, true);
            const { review } = approval;
            await adminWeb.post("/api/session/confirm", { challenge, review });
          } else {
            const page = await newPage();
            await page.goto(connection.href);
            async function verifyAdmin() {
              await page.getByRole("heading", { name: "Sign in to Cells" }).waitFor();
              await page.getByLabel("Handle or email").fill(matt.handle);
              await page.getByLabel("Password").fill(password);
              await page.getByRole("button", { name: "Sign in" }).click();
              await page.getByRole("heading", { name: "Approve assistant connection?" }).waitFor();
              await page.getByText(matt.handle, { exact: true }).waitFor();
              await page.getByText(matt.did, { exact: true }).waitFor();
            }
            await verifyAdmin();
            if (claraInvitation) {
              const fresh = await adminMcp.handoff("sign_in");
              await page.goto(fresh.href);
              await verifyAdmin();
            } else {
              await capture(page, "join-connection");
            }
            assert.equal((await adminMcp.tool("list_invitations")).isError, true);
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

        async function identifyBryanOnPage(page: Page) {
          const existing = page.getByRole("button", { name: "Continue with an existing AT Protocol account" });
          await existing.waitFor();
          assert.ok(!(await page.locator("main").innerText()).includes(bryanEmail));
          await existing.click();
          await page.getByRole("heading", { name: "Sign in with an existing account" }).waitFor();
          await capture(page, "existing-account");
          await page.getByLabel("Handle", { exact: true }).fill(bryan.handle);
          await page.getByLabel("Demo password", { exact: true }).fill(bryanPassword);
          await page.getByRole("button", { name: "Sign in" }).click();
          await page.getByText(bryan.handle, { exact: true }).waitFor();
          await page.getByText(bryan.did, { exact: true }).waitFor();
          assert.ok(!(await page.locator("main").innerText()).includes(bryanEmail));
        }

        async function reviewBryanInvitation() {
          if (profile === "mcp") {
            await bryanWeb.post("/api/identity/start", {
              kind: "join", link: bryanLink(), handle: bryan.handle, password: bryanPassword,
            });
            const review = await bryanWeb.post("/api/identity/review", {});
              assert.deepEqual(review, { ...bryan, kind: "join", review: review.review });
            return review.review as string;
          }
          bryanPage ??= await newPage();
          await openPersonalInvitation(bryanPage, bryanLink());
          await identifyBryanOnPage(bryanPage);
          await capture(bryanPage, "existing-join-review");
          return "";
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
          passSevenDays,
          async reissueBryanInvitation() {
            await signInAdmin();
            return await adminMcp.call("reissue_invitation", { id: bryanInvitation.id }) as unknown as InvitationSummary;
          },
          async revokeBryanInvitation() {
            await signInAdmin();
            await adminMcp.call("revoke_invitation", { id: bryanInvitation.id });
          },
          async rejectOriginalBryanLink() {
            const link = personalLink(bryanEmail, "original");
            if (profile === "mcp") {
              const response = await bryanWeb.send("/api/identity/start", {
                kind: "join", link, handle: bryan.handle, password: bryanPassword,
              });
              assert.equal(response.status, 403);
              return;
            }
            const page = bryanPage ??= await newPage();
            await openPersonalInvitation(page, link);
            await page.getByRole("heading", { name: "Invitation unavailable" }).waitFor();
            await capture(page, "invalid-invitation");
          },
          bryanSignOut,
          async cancelBryanReview() {
            const review = await reviewBryanInvitation();
            if (profile === "mcp") {
              await bryanWeb.post("/api/identity/cancel", { review });
              return;
            }
            const page = bryanPage!;
            await page.getByRole("button", { name: "Cancel" }).click();
            await page.getByRole("heading", { name: "Sign in to Cells" }).waitFor();
          },
          async acceptBryanInvitation() {
            bryanMcp = await connect();
            const handoff = await bryanMcp.handoff("join");
            if (profile === "mcp") {
              await bryanWeb.post("/api/identity/start", {
                kind: "join", link: bryanLink(), challenge: handoff.hash.slice(1), handle: bryan.handle, password: bryanPassword,
              });
              const { review } = await bryanWeb.post("/api/identity/review", {});
              const { challenge } = await bryanWeb.post("/api/identity/confirm", { review });
              const connection = await bryanWeb.post("/api/session/review-account", { challenge });
              assert.equal((await bryanMcp.tool("get_account")).isError, true);
              await bryanWeb.post("/api/session/confirm", { challenge, review: connection.review });
              return;
            }
            const page = bryanPage ??= await newPage();
            await page.goto(handoff.href);
            await page.getByLabel("Invitation link").fill(bryanLink());
            await page.getByRole("button", { name: "Open Invitation" }).click();
            await identifyBryanOnPage(page);
            await page.getByRole("button", { name: "Join Cells" }).click();
            await page.getByRole("heading", { name: "Approve assistant connection?" }).waitFor();
            assert.equal((await bryanMcp.tool("get_account")).isError, true);
            await capture(page, "existing-connection-review");
            await page.getByRole("button", { name: "Approve connection" }).click();
            await page.getByRole("link", { name: "Open Cells" }).click();
          },
          async bryanInvitationStatus() {
            await signInAdmin();
            return (await adminMcp.call("get_invitation", { id: bryanInvitation.id })).status as string;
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
              await bryanWeb.post("/api/identity/start", {
                kind: "connection", challenge, handle: bryan.handle, password: bryanPassword,
              });
              const { review } = await bryanWeb.post("/api/identity/review", {});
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
              assert.equal((await claraMcp.tool("get_account")).isError, true);
              const { review } = approval;
              await participantWeb.post("/api/session/confirm", { challenge, review });
              return;
            }
            const page = claraPage = await newPage();
            if (oauth) {
              claraMcp = await connect();
              const connection = await claraMcp.handoff("sign_in");
              await page.goto(connection.href);
              await page.getByLabel("Handle or email").fill(claraEmail);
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
          async invite(email) { await signInAdmin(); await adminMcp.call("create_invitation", { email }); },
          async invitations() { return (await adminMcp.call("list_invitations")).invitations as InvitationSummary[]; },
          async acceptClaraInvitation() {
            const link = claraLink();
            if (profile === "mcp") {
              claraMcp = await connect();
              const connection = await claraMcp.handoff("join");
              assert.equal(connection.pathname, "/connect/join");
              const challenge = connection.hash.slice(1);
              await participantWeb.post("/api/join/inspect", { link });
              const invitation = await participantWeb.post("/api/join/email", { link });
              assert.deepEqual(invitation, { email: claraEmail });
              const account = await participantWeb.post("/api/join/accept", { link, password });
              const approval = await participantWeb.post("/api/session/review-account", { challenge });
              assert.deepEqual(approval, { email: claraEmail, review: approval.review });
              const { review } = approval;
              assert.equal((await claraMcp.tool("get_account")).isError, true);
              await participantWeb.post("/api/session/confirm", { challenge, review });
              assert.equal((await claraMcp.call("get_account")).id, account.id);
              return;
            }
            claraMcp = await connect();
            const connection = await claraMcp.handoff("join");
            claraPage = await newPage();
            await claraPage.goto(connection.href);
            await claraPage.getByLabel("Invitation link").fill(link);
            await claraPage.getByRole("button", { name: "Open Invitation" }).click();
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
