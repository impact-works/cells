import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";
import { assistantAccess } from "../src/assistant-access.js";

const clara = { id: "account-1", did: "did:plc:clara", email: "clara@example.test" };
const bryan = { id: "account-2", did: "did:plc:bryan", handle: "bryan.test" };
const client_id = "cells-claude";
const redirect_uri = "https://claude.ai/api/mcp/auth_callback";

async function fixture() {
  const dir = await mkdtemp(join(tmpdir(), "access-"));
  const app = createMcpExpressApp();
  const server = createServer(app).listen(0, "127.0.0.1").unref();
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const origin = "http://127.0.0.1:" + address.port;
  const resource = origin + "/mcp";
  let time = Date.now();
  const open = (issuer = origin) => assistantAccess({
    file: join(dir, "connections.sqlite"), origin: issuer, browser: "http://127.0.0.1:4175", now: () => time,
    clients: [{ id: client_id, name: "Claude", redirect: redirect_uri },
      { id: "other", name: "Other", redirect: "https://other.example.test/return" }],
  });
  let access = open();
  app.use((...args: [unknown, unknown, unknown]) => access.router(...args));
  const post = (params: Record<string, string>, path = "/token") => fetch(origin + path, {
    method: "POST", body: new URLSearchParams({ client_id, ...params }),
  });
  async function authorize(extra = {}) {
    const code_verifier = randomBytes(32).toString("base64url");
    const response = await fetch(origin + "/authorize?" + new URLSearchParams({
      client_id, redirect_uri, response_type: "code", state: "client-state", resource,
      code_challenge: createHash("sha256").update(code_verifier).digest("base64url"),
      code_challenge_method: "S256", scope: "offline_access", ...extra,
    }), { redirect: "manual" });
    return { response, code_verifier };
  }
  async function approve(person = clara as typeof clara | typeof bryan) {
    const { response, code_verifier } = await authorize();
    const url = new URL(response.headers.get("location")!);
    assert.equal(url.origin + url.pathname, "http://127.0.0.1:4175/connect");
    const challenge = url.hash.slice(1);
    assert.equal(access.clientName(challenge), "Claude");
    const callback = new URL(access.finish(challenge, person));
    assert.throws(() => access.finish(challenge, person));
    assert.equal(callback.origin + callback.pathname, redirect_uri);
    assert.equal(callback.searchParams.get("state"), "client-state");
    assert.equal(callback.searchParams.get("iss"), origin + "/");
    const code = callback.searchParams.get("code")!;
    assert.ok(code);
    return { grant_type: "authorization_code", code, code_verifier, redirect_uri, resource };
  }
  return {
    get access() { return access; }, origin, resource, authorize, approve, post,
    advance(ms: number) { time += ms; },
    restart(issuer = origin) { access.close(); access = open(issuer); },
    async [Symbol.asyncDispose]() {
      access.close();
      server.close();
      server.closeAllConnections();
      await rm(dir, { recursive: true, force: true });
    },
  };
}

test("Discover Cells, bind the authorization code to the client and exchange it once", async () => {
  await using f = await fixture();
  const meta = await (await fetch(f.origin + "/.well-known/oauth-authorization-server")).json();
  assert.equal(meta.registration_endpoint, undefined);
  assert.deepEqual(meta.code_challenge_methods_supported, ["S256"]);
  const resource = await (await fetch(f.origin + "/.well-known/oauth-protected-resource/mcp")).json();
  assert.deepEqual(resource.authorization_servers, [meta.issuer]);
  assert.equal(resource.resource, f.resource);
  assert.equal((await f.authorize({ redirect_uri: "https://other.example.test" })).response.status, 400);
  const params = await f.approve();
  assert.deepEqual(f.access.list(clara.id), []);
  for (const wrong of [{ client_id: "other" }, { redirect_uri: "https://other.example.test" },
    { resource: "https://wrong.example.test/mcp" }, { code_verifier: "x".repeat(43) }] as Record<string,string>[]) {
    assert.equal((await f.post({ ...params, ...wrong })).status, 400);
  }
  const results = await Promise.all([f.post(params), f.post(params)]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 400]);
  const { access_token } = await results.find(r => r.ok)!.json();
  assert.deepEqual(f.access.authenticate(access_token)?.principal, clara);
});

test("An access token expires before its connection, refresh rotates and disconnect survives restart", async () => {
  await using f = await fixture();
  const first = await (await f.post(await f.approve())).json();
  const second = await (await f.post(await f.approve(bryan))).json();
  const [item] = f.access.list(clara.id);
  assert.equal(f.access.list(clara.id).length, 1);
  assert.equal(item!.name, "Claude");
  assert.throws(() => f.access.disconnect(bryan.id, item!.id));
  f.restart();
  assert.deepEqual(f.access.authenticate(first.access_token)?.principal, clara);
  f.advance(900_000);
  assert.equal(f.access.authenticate(first.access_token), undefined);
  const refresh = (refresh_token: string, extra = {}) =>
    f.post({ grant_type: "refresh_token", refresh_token, resource: f.resource, ...extra });
  assert.equal((await refresh(first.refresh_token, { client_id: "other" })).status, 400);
  const next = await (await refresh(first.refresh_token)).json();
  assert.notEqual(next.refresh_token, first.refresh_token);
  assert.equal(f.access.authenticate(next.access_token)?.id, item!.id);
  f.access.disconnect(clara.id, item!.id);
  f.restart();
  assert.equal(f.access.authenticate(next.access_token), undefined);
  assert.equal((await refresh(next.refresh_token)).status, 400);
  const other = await (await refresh(second.refresh_token)).json();
  assert.deepEqual(f.access.authenticate(other.access_token)?.principal, bryan);
  assert.equal((await refresh(second.refresh_token)).status, 400);
  assert.equal(f.access.authenticate(other.access_token), undefined);
});

test("Cancelling, waiting too long or revoking leaves no usable grant", async () => {
  await using f = await fixture();
  const begin = async () => new URL((await f.authorize()).response.headers.get("location")!).hash.slice(1);
  const cancelled = await begin();
  assert.equal(new URL(f.access.finish(cancelled)).searchParams.get("error"), "access_denied");
  assert.throws(() => f.access.finish(cancelled, clara));
  const waiting = await begin();
  f.advance(600_000);
  assert.throws(() => f.access.finish(waiting, clara));
  const stale = await f.approve();
  f.advance(60_000);
  assert.equal((await f.post(stale)).status, 400);
  const grant = await (await f.post(await f.approve())).json();
  assert.equal((await f.post({ token: grant.access_token }, "/revoke")).status, 200);
  assert.equal(f.access.authenticate(grant.access_token), undefined);
  const active = await (await f.post(await f.approve())).json();
  f.advance(30 * 86_400_000);
  assert.deepEqual(f.access.list(clara.id), []);
  assert.equal((await f.post({ grant_type: "refresh_token", refresh_token: active.refresh_token, resource: f.resource })).status, 400);
});

test("The owner can disconnect a previous tunnel without accepting credentials issued for it", async () => {
  await using f = await fixture();
  const grant = await (await f.post(await f.approve())).json();
  f.restart("https://tunnel.example.test");
  assert.equal(f.access.authenticate(grant.access_token), undefined);
  const [prior] = f.access.list(clara.id);
  assert.ok(prior);
  f.access.disconnect(clara.id, prior.id);
  f.restart();
  assert.equal(f.access.authenticate(grant.access_token), undefined);
  assert.equal((await f.post({ grant_type: "refresh_token", refresh_token: grant.refresh_token })).status, 400);
});
