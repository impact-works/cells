import { test } from "node:test";
import { request, type IncomingMessage } from "node:http";
import { text } from "node:stream/consumers";
import { cellsOrigin } from "../src/installation.js";
import { createJoinAccounts } from "../src/identity.js";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createIdentity } from "@cells/application";
import { openMemoryStore, openMemorySystemInvitationEmails } from "@cells/storage/memory";
import { listenCells } from "../src/join.js";

test("HTTP requires the right grant for each session, including after disconnect", async t => {
  let sent = 0;
  let browser = "";
  const matt = { did: "did:plc:matt", handle: "admin.test" };
  const identity = createIdentity({ operatorDid: matt.did, now: () => new Date(), store: openMemoryStore(),
    emails: openMemorySystemInvitationEmails(), origin: () => browser, async submit() { sent++; return "Sent"; } });
  const { id } = await identity.signIn(matt.did);
  const connector = await listenCells({ identity, port: 0, frontend: { index: Buffer.from("<head></head>"), assets: new Map() } });
  t.after(connector.close);
  const { origin, access } = connector;
  browser = origin;
  const url = new URL("/mcp", origin);
  const unauthenticated = await fetch(url);
  assert.equal(unauthenticated.status, 401);
  assert.ok(unauthenticated.headers.get("www-authenticate")?.includes(origin + "/.well-known/oauth-protected-resource/mcp"));
  assert.equal((await fetch(url, { headers: { Origin: "https://unrelated.example.test" } })).status, 403);
  for (const path of ["/", "/connect", "/api/account"]) {
    assert.equal((await fetch(origin + path)).status, 200, path);
  }
  for (const path of ["/@vite/client", "/register"]) {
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
    const handoff = new URL(response.headers.get("location")!);
    assert.equal(handoff.origin + handoff.pathname, origin + "/connect");
    const challenge = handoff.hash.slice(1);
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

test("The public origin must be a bare HTTPS origin or the local default", () => {
  for (const value of ["http://cells.social", "https://cells.social/", "https://cells.social/pilot",
    "https://user@cells.social", "https://cells.social?x", "https://cells.social#fragment", "invalid"]) {
    assert.throws(() => cellsOrigin(value), /CELLS_ORIGIN/);
  }
  assert.equal(cellsOrigin("http://127.0.0.1:4175"), "http://127.0.0.1:4175");
});

test("A TLS proxy can serve browser and assistant sign-in from cells.social", async () => {
  const origin = cellsOrigin("https://cells.social");
  const matt = { did: "did:plc:matt", handle: "admin.test" };
  let invitation = "";
  const identity = createIdentity({ operatorDid: matt.did, now: () => new Date(), store: openMemoryStore(),
    emails: openMemorySystemInvitationEmails(), origin: () => origin,
    async submit(message) { invitation = message.text.split("\n")[2]!; return "Sent"; } });
  const accounts = createJoinAccounts(identity, { verify: async () => matt });
  await using server = await listenCells({ origin, port: 0, accounts, identity,
    cells: () => assert.fail(), frontend: { index: Buffer.from("<head></head>"), assets: new Map() } });

  // Model the proxy's HTTP connection without making a public request.
  async function send(path: string, headers: Record<string, string> = {}, body?: object) {
    const response = await new Promise<IncomingMessage>((resolve, reject) => {
      request(server.listenerOrigin + path, {
        method: body ? "POST" : "GET",
        headers: { host: "cells.social", "content-type": "application/json", ...headers },
      }, resolve).on("error", reject).end(JSON.stringify(body));
    });
    return { status: response.statusCode, headers: response.headers, body: await text(response) };
  }
  for (const path of ["/", "/group/authorize", "/connect", "/api/account"]) {
    assert.equal((await send(path)).status, 200, path);
  }
  for (const path of ["/", "/mcp", "/oauth/identity.json"]) {
    assert.equal((await send(path, { host: "wrong.test", "x-forwarded-host": "cells.social" })).status, 403);
  }
  const signIn = { email: "matt@example.test", password: "fictional" };
  const login = "/api/session/sign-in";
  assert.equal((await send(login, { origin: "http://cells.social", "x-forwarded-proto": "https" }, signIn)).status, 403);
  const signedIn = await send(login, { origin }, signIn);
  assert.equal(signedIn.status, 200);
  const cookie = signedIn.headers["set-cookie"]![0]!;
  assert.match(cookie, /; Secure/);
  const refused = await send("/mcp", { cookie: cookie.split(";")[0]! });
  assert.equal(refused.status, 401);
  assert.equal(refused.headers["www-authenticate"], `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp"`);
  const resource = JSON.parse((await send("/.well-known/oauth-protected-resource/mcp")).body);
  assert.equal(resource.resource, origin + "/mcp");
  assert.deepEqual(resource.authorization_servers, [origin + "/"]);
  const metadata = JSON.parse((await send("/.well-known/oauth-authorization-server")).body);
  assert.equal(metadata.issuer, origin + "/");
  assert.equal(metadata.authorization_endpoint, origin + "/authorize");
  assert.equal(metadata.token_endpoint, origin + "/token");
  assert.equal(metadata.revocation_endpoint, origin + "/revoke");
  const authorize = await send("/authorize?" + new URLSearchParams({
    client_id: "cells-claude", redirect_uri: "https://claude.ai/api/mcp/auth_callback", response_type: "code",
    resource: resource.resource, code_challenge_method: "S256", code_challenge: randomBytes(32).toString("base64url"),
  }));
  assert.equal(authorize.status, 302);
  assert.ok(authorize.headers.location?.startsWith(origin + "/connect#"));
  for (const action of ["identity", "creation", "publication"]) {
    const path = "/oauth/" + action + ".json";
    const client = JSON.parse((await send(path)).body);
    assert.equal(client.client_id, origin + path);
    assert.deepEqual(client.redirect_uris, [origin + (action === "identity" ? "/api/identity/callback" : "/api/group/callback")]);
    if (action === "identity") assert.equal(client.scope, "atproto");
  }
  await identity.forPrincipal(matt).createSystemInvitation("clara@example.test");
  assert.ok(invitation.startsWith(origin + "/join/"));
});
