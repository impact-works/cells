import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createIdentity } from "@cells/application";
import { openMemoryStore, openMemorySystemInvitationEmails } from "@cells/storage/memory";
import { listenConnector } from "../src/connector.js";

test("HTTP requires the right grant for each session, including after disconnect", async t => {
  let sent = 0;
  const browser = "http://127.0.0.1:4175";
  const matt = { did: "did:plc:matt", handle: "admin.test" };
  const identity = createIdentity({ operatorDid: matt.did, now: () => new Date(), store: openMemoryStore(),
    emails: openMemorySystemInvitationEmails(), origin: () => browser, async submit() { sent++; return "Sent"; } });
  const { id } = await identity.signIn(matt.did);
  const connector = await listenConnector({ browser, identity, port: 0 });
  t.after(connector.close);
  const { origin, access } = connector;
  const url = new URL("/mcp", origin);
  const unauthenticated = await fetch(url);
  assert.equal(unauthenticated.status, 401);
  assert.ok(unauthenticated.headers.get("www-authenticate")?.includes(origin + "/.well-known/oauth-protected-resource/mcp"));
  assert.equal((await fetch(url, { headers: { Origin: "https://unrelated.example.test" } })).status, 403);
  for (const path of ["/", "/api/account", "/api/session/verify", "/@vite/client", "/register"]) {
    assert.equal((await fetch(origin + path)).status, 404);
  }
  const diagnostic = t.mock.method(console, "error", () => {});
  const bad = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{private" });
  assert.doesNotMatch(await bad.text(), /private|SyntaxError/);
  assert.deepEqual(diagnostic.mock.calls.map(call => call.arguments), [["Cells MCP request failed (SyntaxError)"]]);
  diagnostic.mock.restore();
  async function connect() {
    const code_verifier = randomBytes(32).toString("base64url");
    const client_id = "cells-claude";
    const redirect_uri = "https://claude.ai/api/mcp/auth_callback";
    const response = await fetch(origin + "/authorize?" + new URLSearchParams({ client_id, redirect_uri, response_type: "code",
      resource: url.href, code_challenge_method: "S256", code_challenge: createHash("sha256").update(code_verifier).digest("base64url"),
    }), { redirect: "manual" });
    const challenge = new URL(response.headers.get("location")!).hash.slice(1);
    const callback = new URL(access.finish(challenge, { ...matt, id }));
    const code = callback.searchParams.get("code")!;
    const tokens = await (await fetch(origin + "/token", { method: "POST", body: new URLSearchParams({
      grant_type: "authorization_code", client_id, redirect_uri, code, code_verifier, resource: url.href,
    }) })).json();
    const authorization = "Bearer " + tokens.access_token;
    const transport = new StreamableHTTPClientTransport(url, { requestInit: { headers: { authorization } } });
    const client = new Client({ name: "test", version: "1" });
    t.after(() => client.close());
    await client.connect(transport);
    return { client, authorization, transport };
  }
  const a = await connect(), b = await connect();
  const data = (reply: Awaited<ReturnType<Client["callTool"]>>) => reply.structuredContent as Record<string, unknown>;
  const invitation = { name: "create_system_invitation", arguments: { email: "clara@example.test" } };
  assert.equal(data(await a.client.callTool(invitation)).status, "Pending");
  assert.equal(sent, 1);
  const headers = { authorization: b.authorization, "mcp-session-id": a.transport.sessionId! };
  assert.equal((await fetch(url, { method: "DELETE", headers })).status, 404);
  const result = await a.client.callTool({ name: "list_connections" });
  const list = data(result).connections as {id: string; current: boolean}[];
  assert.equal(list.length, 2);
  const current = list.find(c => c.current)!;
  assert.equal((await b.client.callTool({ name: "disconnect_connection", arguments: { id: current.id } })).isError, undefined);
  await assert.rejects(a.client.callTool(invitation));
  assert.equal(sent, 1);
  assert.equal(data(await b.client.callTool({ name: "get_account" })).id, id);
});
