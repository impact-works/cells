import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createIdentity, Unavailable, type InvitationMessage, type InvitationSummary } from "@cells/application";
import { createJoinSessions, listenJoinWeb, openJoinConnection } from "@cells/host";
import { openMemoryInvitationEmails, openMemoryStore } from "@cells/storage/memory";
import { openSQLiteJoinStore } from "@cells/storage/sqlite";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { chromium } from "playwright";
import { screenshot } from "./browser.js";

export const matt = { did: "did:plc:fictionalmatt", handle: "matt.example.test" };
export const claraEmail = "clara@example.test";
const password = "fictional-password";

export interface JoinDriver {
  invite(email: string): Promise<void>;
  invitations(): Promise<InvitationSummary[]>;
}

export async function joinFixture(file: boolean) {
  const directory = file ? await mkdtemp(join(tmpdir(), "cells-join-")) : undefined;
  try {
    const sqlite = directory && await openSQLiteJoinStore(join(directory, "join.sqlite"));
    const store = sqlite || openMemoryStore();
    const inbox = { messages: [] as InvitationMessage[] };
    const now = () => new Date("2026-12-29T20:00:00Z");
    const sessions = createJoinSessions(async (identifier, suppliedPassword) => {
      if (identifier !== matt.handle || suppliedPassword !== password) throw new Unavailable();
      return matt;
    }, now);
    let identity: ReturnType<typeof createIdentity>;
    let web: Awaited<ReturnType<typeof listenJoinWeb>> | undefined;
    const origin = () => web?.origin ?? "http://127.0.0.1:4175";
    const resources = new AsyncDisposableStack();
    if (directory) resources.defer(() => rm(directory, { recursive: true, force: true }));
    if (sqlite) resources.defer(() => sqlite.close());

    return {
      inbox,
      setup: {
        configureAdministrator() {
          identity = createIdentity({
            store, administratorDid: matt.did, now, origin,
            emails: sqlite ? sqlite.emails : openMemoryInvitationEmails(),
            async submit(message) { inbox.messages.push(message); return "Sent"; },
          });
        },
        async assertEmpty() { assert.deepEqual(await identity.forPrincipal(matt).listInvitations(), []); },
      },
      async start(profile?: "mcp" | "browser"): Promise<JoinDriver> {
        if (!profile) {
          const admin = identity.forPrincipal(matt);
          return {
            async invite(email) { await admin.createInvitation(email); },
            invitations: admin.listInvitations,
          };
        }

        web = await listenJoinWeb(sessions, 0, profile === "mcp" ? { index: Buffer.alloc(0), assets: new Map() } : undefined);
        resources.defer(web.close);
        const server = openJoinConnection(identity, sessions, origin);
        const client = new Client({ name: "cells-join-test", version: "0.0.0" });
        const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
        resources.defer(() => server.close());
        resources.defer(() => client.close());
        await server.connect(serverTransport);
        await client.connect(clientTransport);

        async function call(tool: string, args?: Record<string, string>) {
          const result = await client.callTool({ name: tool, arguments: args });
          assert.ok(!result.isError && result.structuredContent, `${tool} must succeed`);
          return result.structuredContent as Record<string, unknown>;
        }

        async function signIn() {
          const { url } = await call("sign_in");
          assert.equal(typeof url, "string");
          const connection = new URL(url as string);
          assert.equal(connection.origin, origin());
          if (profile === "mcp") {
            async function post(path: string, body: object) {
              const response = await fetch(origin() + path, {
                method: "POST", headers: { Origin: origin(), "Content-Type": "application/json" }, body: JSON.stringify(body),
              });
              assert.equal(response.status, 200);
              return response.json();
            }
            const challenge = connection.hash.slice(1);
            const { review } = await post("/api/session/verify", { challenge, identifier: matt.handle, password });
            await post("/api/session/confirm", { challenge, review });
            return;
          }

          const browser = await chromium.launch({ executablePath: process.env.CELLS_CHROMIUM_EXECUTABLE });
          resources.defer(() => browser.close());
          const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
          page.setDefaultTimeout(8_000);
          await page.goto(connection.href);
          await page.getByRole("heading", { name: "Sign in to Cells" }).waitFor();
          await page.getByLabel("Handle or email").fill(matt.handle);
          await page.getByLabel("Password").fill(password);
          await page.getByRole("button", { name: "Sign in" }).click();
          await page.getByText(matt.handle, { exact: true }).waitFor();
          await screenshot(page, "desktop-join-connection");
          await page.setViewportSize({ width: 390, height: 844 });
          await screenshot(page, "narrow-join-connection");
          await page.getByRole("button", { name: "Approve connection" }).click();
          await page.getByRole("heading", { name: "Connection approved" }).waitFor();
        }

        return {
          async invite(email) { await signIn(); await call("create_invitation", { email }); },
          async invitations() { return (await call("list_invitations")).invitations as InvitationSummary[]; },
        };
      },
      close: () => resources.disposeAsync(),
    };
  } catch (error) {
    if (directory) await rm(directory, { recursive: true, force: true });
    throw error;
  }
}
