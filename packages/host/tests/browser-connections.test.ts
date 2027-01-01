import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { test, type TestContext } from "node:test";
import { createIdentity } from "@cells/application";
import { createJoinHttpServer, loopback } from "@cells/http";
import { openMemoryStore, openMemorySystemInvitationEmails } from "@cells/storage/memory";
import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";
import { assistantAccess } from "../src/assistant-access.js";
import { createJoinAccounts } from "../src/identity.js";
import { createJoinSessions } from "../src/join-sessions.js";

const clara = { email: "clara@example.test", did: "did:plc:clara" };
const bryan = { email: "bryan@example.test", did: "did:plc:bryan" };
const handle = "clara.example.test";
const redirect = "https://claude.ai/api/mcp/auth_callback";

async function listen(t: TestContext, server: ReturnType<typeof createServer>) {
  server.listen(0, loopback);
  await once(server, "listening");
  t.after(() => { server.close(); server.closeAllConnections(); });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return `http://${loopback}:${address.port}`;
}

async function fixture(t: TestContext) {
  const now = () => new Date();
  let browser = "http://127.0.0.1:4175";
  let invitation = "";
  const identity = createIdentity({ store: openMemoryStore(), emails: openMemorySystemInvitationEmails(),
    operatorDid: clara.did, now, origin: () => browser,
    async submit({ text }) { invitation = text.split("\n")[2]!; return "Sent"; },
  });
  const app = createMcpExpressApp();
  const issuer = await listen(t, createServer(app));
  const access = assistantAccess({ file: ":memory:", origin: issuer, browser });
  app.use(access.router);
  t.after(() => access.close());
  const accounts = createJoinAccounts(identity, {
    oauth: {
      async start(requested) {
        assert.equal(requested, handle);
        const issuer = "https://pds.example.test", state = "fictional-provider-state";
        const url = new URL("/api/identity/callback", browser);
        url.search = new URLSearchParams({ state, iss: issuer, code: "fictional-provider-code" }).toString();
        return { url, issuer, state, did: clara.did };
      },
      async complete(params) {
        assert.equal(params.get("code"), "fictional-provider-code");
        return { did: clara.did, handle };
      },
    },
    async provision({ email, handle, password }) {
      assert.equal(email, "nina@example.test");
      assert.equal(password, "fictional");
      return { did: "did:plc:nina", handle };
    },
    async verify(email, password) {
      assert.equal(password, "fictional");
      const person = email === clara.email ? clara : bryan;
      return { did: person.did, handle: "private.test" };
    },
  });
  const sessions = createJoinSessions(accounts.verifyConnection, now, access, identity);
  browser = await listen(t, createJoinHttpServer(sessions, accounts, { index: Buffer.from("<head></head>"), assets: new Map() },
    (_transport, _operation, error) => { t.diagnostic(String(error)); }));
  await identity.forPrincipal(clara).createSystemInvitation(bryan.email);
  await identity.acceptSystemInvitation(invitation, bryan.did);

  function client() {
    const cookies = new Map<string, string>();
    const cookieHeader = () => Array.from(cookies, ([key, value]) => `${key}=${value}`).join("; ");
    const get = (path: string) => fetch(new URL(path, browser), {
      redirect: "manual", headers: { Cookie: cookieHeader() },
    });
    async function post(endpoint: string, body: object, account?: string) {
      const response = await fetch(browser + "/api/" + endpoint, {
        method: "POST", headers: { "Content-Type": "application/json", Origin: browser,
          Cookie: cookieHeader(),
          ...(account && { "X-Cells-Account": account }) },
        body: JSON.stringify(body),
      });
      for (const header of response.headers.getSetCookie()) {
        const [cookie] = header.split(";");
        const [key, value] = cookie!.split("=");
        cookies.set(key!, value!);
      }
      return response;
    }
    async function signIn(email: string) {
      const response = await post("session/sign-in", { email, password: "fictional" });
      assert.equal(response.status, 200);
      return (await response.json()).id as string;
    }
    return { post, get, signIn };
  }

  async function begin() {
    const code_verifier = randomBytes(32).toString("base64url");
    const code_challenge = createHash("sha256").update(code_verifier).digest("base64url");
    const client_id = "cells-claude";
    const redirect_uri = redirect;
    const resource = issuer + "/mcp";
    const response = await fetch(issuer + "/authorize?" + new URLSearchParams({
      response_type: "code", client_id, redirect_uri, state: "example-state", resource,
      code_challenge, code_challenge_method: "S256",
    }), { redirect: "manual" });
    assert.equal(response.status, 302);
    const handoff = new URL(response.headers.get("location")!);
    return {
      challenge: handoff.hash.slice(1),
      async exchange(location: string) {
        const callback = new URL(location);
        assert.equal(callback.origin + callback.pathname, redirect);
        assert.equal(callback.searchParams.get("state"), "example-state");
        const code = callback.searchParams.get("code");
        assert.ok(code);
        const response = await fetch(issuer + "/token", { method: "POST", body: new URLSearchParams({
          grant_type: "authorization_code", code, code_verifier, client_id, redirect_uri, resource,
        }) });
        assert.equal(response.status, 200);
        return (await response.json()).access_token as string;
      },
    };
  }
  async function invite(email: string) {
    await identity.forPrincipal(clara).createSystemInvitation(email);
    return invitation;
  }
  return { access, begin, client, identity, invite };
}

test("A signed-in Account reviews the named assistant and can disconnect it from Cells", async t => {
  const { access, begin, client } = await fixture(t);
  const web = client();
  const id = await web.signIn(clara.email);
  const request = await begin();
  const details = await web.post("session/details", { challenge: request.challenge });
  assert.equal(details.status, 200);
  const { client: name, review } = await details.json();
  assert.equal(name, "Claude");
  assert.equal(review.email, clara.email);
  assert.deepEqual(await (await web.post("connections/list", {}, id)).json(), { connections: [] });

  const confirm = await web.post("session/confirm", { challenge: request.challenge, review: review.review });
  assert.equal(confirm.status, 200);
  const token = await request.exchange((await confirm.json()).location);
  assert.deepEqual(access.authenticate(token)?.principal, { ...clara, id });
  const { connections } = await (await web.post("connections/list", {}, id)).json();
  assert.equal(connections[0].name, "Claude");

  const other = client();
  const otherId = await other.signIn(bryan.email);
  assert.equal((await other.post("connections/disconnect", { id: connections[0].id }, otherId)).status, 403);
  assert.equal((await web.post("connections/disconnect", { id: connections[0].id }, id)).status, 200);
  assert.equal(access.authenticate(token), undefined);
});

test("A displayed review cannot approve from another browser or after the signed-in Account switches", async t => {
  const { begin, client } = await fixture(t);
  const web = client();
  const another = client();
  await web.signIn(clara.email);
  const { challenge } = await begin();
  const details = await web.post("session/details", { challenge });
  assert.equal(details.status, 200);
  const initial = (await details.json()).review;
  const { review } = await (await web.post("session/details", { challenge })).json();
  assert.equal((await web.post("session/confirm", { challenge, review: initial.review })).status, 403);
  await another.signIn(clara.email);
  assert.equal((await another.post("session/confirm", { challenge, review: review.review })).status, 403);
  await web.signIn(bryan.email);
  assert.equal((await web.post("session/confirm", { challenge, review: review.review })).status, 403);
});

test("Cancelling a signed-out review makes its approval unavailable without creating an Account", async t => {
  const { begin, client, identity } = await fixture(t);
  const web = client();
  const { challenge } = await begin();
  const reviewed = await web.post("session/verify", { challenge, identifier: clara.email, password: "fictional" });
  assert.equal(reviewed.status, 200);
  const { review } = await reviewed.json();
  const cancelled = await web.post("session/cancel", { challenge });
  assert.equal(cancelled.status, 200);
  const callback = new URL((await cancelled.json()).location);
  assert.equal(callback.origin + callback.pathname, redirect);
  assert.equal(callback.searchParams.get("error"), "access_denied");
  assert.equal(callback.searchParams.has("code"), false);
  assert.equal((await web.post("session/confirm", { challenge, review })).status, 403);
  assert.equal(await identity.findAccount(clara.did), undefined);
});

test("Provider sign-in names the client before approval and only then creates the operator Account", async t => {
  const { access, begin, client, identity } = await fixture(t);
  const web = client();
  const request = await begin();
  assert.equal((await web.get("/connect")).status, 200);
  assert.equal(await identity.findAccount(clara.did), undefined);
  const started = await web.post("identity/start", { kind: "connection", challenge: request.challenge, handle });
  assert.equal(started.status, 200);
  const providerReturn = await web.get((await started.json()).location);
  assert.equal(providerReturn.headers.get("location"), "/identity");
  const reviewed = await web.post("identity/review", {});
  assert.equal(reviewed.status, 200);
  const { client: name, handle: person, review } = await reviewed.json();
  assert.equal(name, "Claude");
  assert.equal(person, handle);
  assert.equal(await identity.findAccount(clara.did), undefined);

  const confirmed = await web.post("identity/confirm", { review });
  assert.equal(confirmed.status, 200);
  const token = await request.exchange((await confirmed.json()).location);
  const account = await identity.findAccount(clara.did);
  assert.ok(account);
  assert.deepEqual(access.authenticate(token)?.principal, { did: clara.did, handle, id: account.id });
});

test("Changing the browser Account invalidates a displayed provider review", async t => {
  const { begin, client, identity } = await fixture(t);
  const web = client();
  const { challenge } = await begin();
  const started = await web.post("identity/start", { kind: "connection", challenge, handle });
  assert.equal(started.status, 200);
  assert.equal((await web.get((await started.json()).location)).headers.get("location"), "/identity");
  const displayed = await web.post("identity/review", {});
  assert.equal(displayed.status, 200);
  const { review } = await displayed.json();

  await web.signIn(bryan.email);
  assert.equal((await web.post("identity/confirm", { review })).status, 403);
  assert.equal(await identity.findAccount(clara.did), undefined);
});

test("A participant joins with their invitation and connects the named assistant in one action", async t => {
  const { access, begin, client, invite } = await fixture(t);
  const web = client();
  const request = await begin();
  const link = await invite("nina@example.test");
  const details = await web.post("session/details", { challenge: request.challenge });
  assert.equal(details.status, 200);
  assert.deepEqual(await details.json(), { client: "Claude" });
  assert.equal((await web.get("/connect/join")).status, 200);
  const approved = await web.post("join/accept", { challenge: request.challenge, link, password: "fictional" });
  assert.equal(approved.status, 200);
  const { id, location } = await approved.json();
  const token = await request.exchange(location);
  const { account } = await (await web.get("/api/account")).json();
  assert.equal(account.id, id);
  assert.deepEqual(access.authenticate(token)?.principal, { id, did: "did:plc:nina", email: "nina@example.test" });
});
