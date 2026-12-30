import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { createIdentity } from "@cells/application";
import { openMemoryInvitationEmails, openMemoryStore } from "@cells/storage/memory";
import { createJoinAccounts, createJoinSessions, listenJoinWeb } from "../src/index.js";
import { organizations } from "../src/organizations.js";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { signedInCells } from "../src/signed-in-cells.js";
import { withProof } from "../src/personal-proof.js";
import { ScopePermissions } from "@atproto/oauth-scopes";
import { creationScope } from "../src/identity-oauth.js";
import { approveMethod, provisionMethod } from "../src/provision.js";

test("the signed-in browser creates an Organization and signing out removes access", async t => {
  const now = () => new Date();
  let link = "";
  const identity = createIdentity({ store: openMemoryStore(), emails: openMemoryInvitationEmails(), now,
    origin: () => "http://127.0.0.1:4175", administratorDid: "admin",
    async submit(message) { link = message.text.split("\n")[2]!; return "Sent"; } });
  await identity.forPrincipal({ did: "admin" }).createInvitation("clara@example.test");
  const did = "did:plc:clara";
  await identity.acceptInvitation(link, did);
  const root = await mkdtemp(tmpdir() + "/cells-session-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = openMemoryStore();
  const service = await organizations(root, {
    async setup(_, name, creator) { assert.equal(creator, did); assert.equal(name, "Wildflower"); return "repo"; },
    async connect() { return store; },
  });
  t.after(service.close);
  const accounts = createJoinAccounts(identity, { verify: async () => ({ did, handle: "hidden.test" }) });
  const web = await listenJoinWeb(createJoinSessions(accounts.verifyConnection, now), accounts, 0,
    { index: Buffer.alloc(0), assets: new Map() }, principal => service.forAccount({ id: principal.id, did: principal.did }, async () => "token"));
  t.after(web.close);
  let cookie = "";
  let displayed = "";
  const post = (path: string, body: object, expected = displayed) => fetch(web.origin + "/api/" + path, {
    method: "POST", headers: { Origin: web.origin, "Content-Type": "application/json", Cookie: cookie, ...(expected && { "X-Cells-Account": expected }) }, body: JSON.stringify(body),
  });
  const login = await post("session/sign-in", { email: "clara@example.test", password: "fictional" });
  assert.equal(login.status, 200);
  displayed = (await login.json()).id;
  cookie = login.headers.get("set-cookie")!.split(";")[0]!;
  const id = randomUUID();
  const name = "Wildflower";
  const command = { type: "CreateOrganization", id, name };
  assert.equal((await post("execute", command, randomUUID())).status, 404);
  assert.equal((await post("execute", command)).status, 200);
  assert.deepEqual(await (await post("query", { type: "ListOrganizations" })).json(), { type: "ListOrganizations", organizations: [{ id, name }] });
  assert.equal((await post("execute", { ...command, did })).status, 400);
  assert.equal((await post("session/sign-out", {}, randomUUID())).status, 403);
  assert.equal((await post("session/sign-out", {})).status, 200);
  assert.equal((await post("query", { type: "ListOrganizations" })).status, 404);
});

test("additional provider consent belongs to one creation, one session and one identity", async t => {
  const root = await mkdtemp(tmpdir() + "/cells-consent-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = openMemoryStore();
  let setups = 0;
  const workspace = await organizations(root, {
    async setup() { setups++; return "repo"; }, async connect() { return store; },
  });
  t.after(workspace.close);
  const account = { id: randomUUID(), did: "did:plc:clara", handle: "clara.test" };
  let subject = account.did;
  let current = true;
  const cells = signedInCells(workspace, () => "http://127.0.0.1:4175", () => ({
    oauth: {
      async start() { return { url: new URL("https://example.test"), issuer: "issuer", state: "state", did: account.did }; },
      async complete() { return withProof({ did: subject, handle: account.handle }, async () => "proof"); },
    }, async [Symbol.asyncDispose]() {},
  }));
  const command = { type: "CreateOrganization" as const, id: randomUUID(), name: "Wildflower" };
  const params = new URLSearchParams("state=state&iss=issuer&code=good");
  async function start() {
    const result = await cells(account, () => current).execute(command);
    assert.ok("authorize" in result);
    const challenge = new URL(result.authorize).hash.slice(1);
    assert.equal(cells.consent.review(challenge), "Wildflower");
    await cells.consent.start(challenge, "browser");
  }
  await start();
  await assert.rejects(cells.consent.complete("browser", new URLSearchParams("state=state&iss=issuer&error=denied")));
  await start();
  subject = "did:plc:bryan";
  await assert.rejects(cells.consent.complete("browser", params));
  subject = account.did;
  await start();
  current = false;
  await assert.rejects(cells.consent.complete("browser", params));
  assert.equal(setups, 0);
  current = true;
  await start();
  await assert.rejects(cells.consent.complete("other", params));
  assert.equal(await cells.consent.complete("browser", params), command.id);
  assert.deepEqual(await cells(account, () => current).execute(command), { id: command.id });
  await assert.rejects(cells.consent.complete("browser", params));
  assert.equal(setups, 1);
});

test("the PDS recognises the two requested operations on the advertised Group Host service", () => {
  const permissions = new ScopePermissions(creationScope);
  const aud = "did:web:localhost%3A42600#atgrp";
  for (const lxm of [approveMethod, provisionMethod]) {
    assert.ok(permissions.allowsRpc({ aud, lxm }));
    assert.ok(!permissions.allowsRpc({ aud: "did:web:other.test#atgrp", lxm }));
  }
  assert.ok(!permissions.allowsRpc({ aud, lxm: "com.atproto.repo.createRecord" }));
});
