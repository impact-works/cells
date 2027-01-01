import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { createIdentity } from "@cells/application";
import { openMemorySystemInvitationEmails, openMemoryStore } from "@cells/storage/memory";
import { createJoinAccounts, createJoinSessions, listenJoinWeb } from "../src/index.js";
import { organizations } from "../src/organizations.js";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { signedInCells } from "../src/signed-in-cells.js";
import { withProof } from "../src/personal-proof.js";
import { creationScope } from "../src/identity-oauth.js";

test("the signed-in browser creates an Organization and signing out removes access", async t => {
  const now = () => new Date();
  let link = "";
  const identity = createIdentity({ store: openMemoryStore(), emails: openMemorySystemInvitationEmails(), now,
    origin: () => "http://127.0.0.1:4175", operatorDid: "admin",
    async submit(message) { link = message.text.split("\n")[2]!; return "Sent"; } });
  await identity.forPrincipal({ did: "admin" }).createSystemInvitation("clara@example.test");
  const did = "did:plc:clara";
  await identity.acceptSystemInvitation(link, did);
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
    async setup(_, _name, _creator, proof) {
      assert.equal(await proof("org.atgrp.internal.provisionGroup"), "proof");
      setups++;
      return "repo";
    },
    async connect() { return store; },
  });
  t.after(workspace.close);
  const account = { id: randomUUID(), did: "did:plc:clara", handle: "clara.test" };
  let subject = account.did;
  let current = true;
  const cells = signedInCells(workspace, () => "http://127.0.0.1:4175", () => {
    let disposed = false;
    return {
      oauth: {
        async start() { return { url: new URL("https://example.test"), issuer: "issuer", state: "state", did: account.did }; },
        async complete() {
          return withProof({ did: subject, handle: account.handle }, async () => {
            assert.equal(disposed, false, "The grant is available until the Group operation finishes");
            return "proof";
          });
        },
      },
      async [Symbol.asyncDispose]() { disposed = true; },
    };
  });
  const command = { type: "CreateOrganization" as const, id: randomUUID(), name: "Wildflower" };
  const params = new URLSearchParams("state=state&iss=issuer&code=good");
  async function start() {
    const result = await cells(account, () => current).execute(command);
    assert.ok("authorize" in result);
    const challenge = new URL(result.authorize).hash.slice(1);
    assert.equal(cells.consent.review(challenge), "Create Wildflower");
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

test("only the two Group operations target the exact service, preserving the escaped port", () => {
  const target = "aud=did%3Aweb%3Alocalhost%253A42600%23atgrp";
  assert.deepEqual(creationScope.split(" "), [
    "atproto",
    "rpc:org.atgrp.internal.provisionGroup?" + target,
    "rpc:org.atgrp.internal.approveAuthorization?" + target,
  ]);
});

test("a stale publication returns to fresh review after its Account signs in again", async t => {
  const root = await mkdtemp(tmpdir() + "/cells-consent-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = openMemoryStore();
  await using workspace = await organizations(root, {
    async setup() { return "did:plc:abcdefghijklmnopqrstuvwx"; },
    async connect() { return store; },
    async authorize() { assert.fail("The old summary is stale"); },
  });
  let origin = "";
  let invitation = "";
  const now = () => new Date();
  const clara = { did: "did:plc:clara", handle: "clara.test" };
  const bryan = { did: "did:plc:bryan", handle: "bryan.test" };
  const identity = createIdentity({ store: openMemoryStore(), emails: openMemorySystemInvitationEmails(),
    operatorDid: clara.did, now, origin: () => origin,
    async submit({ text }) { invitation = text.split("\n")[2]!; return "Sent"; },
  });
  const account = { ...await identity.signIn(clara.did), ...clara };
  const accounts = createJoinAccounts(identity, { oauth: {
    async start(handle) {
      const person = handle === clara.handle ? clara : bryan;
      const issuer = "https://pds.example.test", state = "return-state";
      const url = new URL("/api/identity/callback", origin);
      url.search = new URLSearchParams({ state, iss: issuer, code: person.handle }).toString();
      return { url, state, issuer, did: person.did };
    },
    async complete(params) { return params.get("code") === clara.handle ? clara : bryan; },
  } });
  const admin = workspace.forAccount(account, async () => "proof");
  const organizationId = randomUUID(), databaseId = randomUUID(), tableId = randomUUID();
  const path = { organizationId, databaseId, tableId };
  await admin.execute({ type: "CreateOrganization", id: organizationId, name: "Wildflower" });
  await admin.execute({ type: "CreateDatabase", organizationId, id: databaseId, name: "Ski days" });
  await admin.execute({ type: "CreateTable", organizationId, databaseId, id: tableId, name: "Hills" });
  let requested;
  const cells = signedInCells(workspace, () => "http://127.0.0.1:4175", purpose => {
    requested = purpose;
    return { oauth: {
      async start() { return { url: new URL("https://example.test"), issuer: "issuer", state: "state", did: account.did }; },
      async complete() { return withProof({ ...account }, async () => "proof"); },
    }, async [Symbol.asyncDispose]() {} };
  });
  const preview = await admin.query({ type: "PreviewPublication", ...path });
  assert.equal(preview.type, "PreviewPublication");
  const result = await cells(account, () => true).publishView!({
    ...path, type: "PublishView", fieldId: preview.field.id, revision: preview.revision, destination: preview.destination,
  });
  assert.ok("authorize" in result);
  const web = await listenJoinWeb(createJoinSessions(accounts.verifyConnection, now), accounts, 0,
    { index: Buffer.alloc(0), assets: new Map() }, cells);
  t.after(web.close);
  origin = web.origin;
  await identity.forPrincipal(clara).createSystemInvitation("bryan@example.test");
  const bryanAccount = await identity.acceptSystemInvitation(invitation, bryan.did);

  const post = (path: string, body: object, cookie = "") => fetch(origin + "/api/" + path, {
    method: "POST", headers: { Origin: origin, "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify(body),
  });
  const challenge = new URL(result.authorize).hash.slice(1);
  const started = await post("group/start", { challenge });
  assert.equal(started.status, 200);
  const groupCookie = started.headers.get("set-cookie")!.split(";")[0]!;

  await admin.execute({ type: "AddRecord", ...path, id: randomUUID(), name: "Snowcap" });
  const callback = await fetch(origin + "/api/group/callback?state=state&iss=issuer&code=good", {
    redirect: "manual", headers: { Cookie: groupCookie },
  });
  const reviewPath = `/organizations/${organizationId}/databases/${databaseId}/tables/${tableId}?review=publication`;
  assert.equal(callback.headers.get("location"), reviewPath + "#group-confirmed");
  assert.equal(requested, "publication");
  assert.equal(callback.headers.get("set-cookie"), null);

  async function returnThroughProvider(handle: string, target: string, groupSession = groupCookie) {
    const started = await post("group/identity", { handle, path: target }, groupSession);
    assert.equal(started.status, 200);
    const attempt = started.headers.get("set-cookie")!.split(";")[0]!;
    const callback = await fetch((await started.json()).location, {
      redirect: "manual", headers: { Cookie: attempt },
    });
    assert.equal(callback.headers.get("location"), "/identity");
    const reviewed = await post("identity/review", {}, attempt);
    assert.equal((await (await fetch(origin + "/api/account", { headers: { Cookie: attempt } })).json()).account, null);
    const { review } = await reviewed.json();
    const signedIn = await post("identity/confirm", { review }, attempt);
    assert.equal(signedIn.status, 200);
    const session = signedIn.headers.getSetCookie().find(cookie => cookie.startsWith("cells_join_session="))!.split(";")[0]!;
    const { account } = await (await fetch(origin + "/api/account", { headers: { Cookie: session } })).json();
    return { ...await signedIn.json(), id: account.id };
  }
  assert.deepEqual(await returnThroughProvider(clara.handle, reviewPath), { signedIn: true, id: account.id, location: reviewPath });
  assert.deepEqual(await returnThroughProvider(bryan.handle, reviewPath), { signedIn: true, id: bryanAccount.id });
  assert.deepEqual(await returnThroughProvider(clara.handle, "//untrusted.example.test"), { signedIn: true, id: account.id });
  assert.deepEqual(await returnThroughProvider(clara.handle, reviewPath, ""), { signedIn: true, id: account.id });

});

test("Fresh email proof resumes a pending Organization only for the connected Account", async t => {
  const root = await mkdtemp(tmpdir() + "/cells-consent-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = openMemoryStore();
  const account = { id: randomUUID(), did: "did:plc:clara", email: "clara@example.test" };
  await using workspace = await organizations(root, {
    async setup(_, _name, did, proof) {
      assert.equal(did, account.did);
      assert.equal(await proof("org.atgrp.internal.provisionGroup"), "verified");
      return "repo";
    },
    async connect() { return store; },
  });
  let current = true;
  let subject = account.did;
  const cells = signedInCells(workspace, () => "http://127.0.0.1:4175", undefined, async (email, password) => {
    assert.equal(email, account.email);
    assert.equal(password, "fictional");
    return withProof({ did: subject, email }, async () => "verified");
  });
  const id = randomUUID();
  const result = await cells(account, () => current, account).execute({ type: "CreateOrganization", id, name: "Wildflower" });
  assert.ok("authorize" in result);
  const challenge = new URL(result.authorize).hash.slice(1);
  assert.deepEqual(cells.consent.reviewDetails(challenge), { action: "Create Wildflower", email: account.email });
  subject = "did:plc:someone-else";
  await assert.rejects(cells.consent.reauthenticate(challenge, "fictional"));
  subject = account.did;
  assert.equal(await cells.consent.reauthenticate(challenge, "fictional"), id);
  await assert.rejects(cells.consent.reauthenticate(challenge, "fictional"));
  assert.deepEqual(await cells(account, () => current).query({ type: "ListOrganizations" }), {
    type: "ListOrganizations", organizations: [{ id, name: "Wildflower" }],
  });

  const expired = withProof({ ...account }, async () => assert.fail("Expired proof reached the Group Host"), Date.now() - 1);
  const pending = await cells(account, () => current, expired).execute({ type: "CreateOrganization", id: randomUUID(), name: "Another" });
  assert.ok("authorize" in pending);
  current = false;
  await assert.rejects(cells.consent.reauthenticate(new URL(pending.authorize).hash.slice(1), "fictional"));
});

test("Personal proof expires while the assistant waits for publication approval", async t => {
  const root = await mkdtemp(tmpdir() + "/cells-consent-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = openMemoryStore();
  await using workspace = await organizations(root, {
    async setup() { return "did:plc:abcdefghijklmnopqrstuvwx"; },
    async connect() { return store; },
    async authorize(_, _destination, _did, proof) {
      assert.equal(await proof("org.atgrp.internal.approveAuthorization"), "fresh-proof");
    },
  });
  const account = { id: randomUUID(), did: "did:plc:clara", email: "clara@example.test" };
  const admin = workspace.forAccount(account, async () => "setup-proof");
  const path = { organizationId: randomUUID(), databaseId: randomUUID(), tableId: randomUUID() };
  await admin.execute({ type: "CreateOrganization", id: path.organizationId, name: "Wildflower" });
  await admin.execute({ type: "CreateDatabase", organizationId: path.organizationId, id: path.databaseId, name: "Ski days" });
  await admin.execute({ type: "CreateTable", organizationId: path.organizationId, databaseId: path.databaseId, id: path.tableId, name: "Hills" });
  const preview = await admin.query({ type: "PreviewPublication", ...path });
  assert.equal(preview.type, "PreviewPublication");

  let time = Date.now();
  t.mock.method(Date, "now", () => time);
  const person = withProof({ ...account }, async () => assert.fail("Expired proof reached the Group Host"), time + 10_000);
  const cells = signedInCells(workspace, () => "http://127.0.0.1:4175", undefined, async (email, password) => {
    assert.equal(email, account.email);
    assert.equal(password, "fictional");
    return withProof({ ...account }, async () => "fresh-proof");
  });
  const assistant = cells(account, () => true, person);
  time += 10_000;
  const result = await assistant.publishView!({
    ...path, type: "PublishView", fieldId: preview.field.id, revision: preview.revision, destination: preview.destination,
  });
  assert.ok("authorize" in result);
  const challenge = new URL(result.authorize).hash.slice(1);
  const { organizationId, databaseId, tableId } = path;
  assert.equal(await cells.consent.reauthenticate(challenge, "fictional"),
    `/organizations/${organizationId}/databases/${databaseId}/tables/${tableId}`);
});

test("A Group completion resolves in the destination browser with no new sign-in", async t => {
  const account = { id: randomUUID(), did: "did:plc:clara", email: "clara@example.test", organizations: [] as [] };
  const organization = `/organizations/${randomUUID()}`;
  const table = `${organization}/databases/${randomUUID()}/tables/${randomUUID()}?review=publication`;
  const unavailable = async (): Promise<never> => { throw new Error("Unexpected identity call"); };
  const cells = Object.assign(() => assert.fail("Completion uses only the consent port"), {
    consent: {
      review() { return "Publish Hills"; },
      async start() { return "https://pds.example.test/authorize"; },
      async complete() { return table; },
      async reauthenticate() { return organization; },
    },
  });
  const web = await listenJoinWeb(createJoinSessions(unavailable, () => new Date()), {
    async signIn() { return account; }, inspectSystemInvitation: unavailable, acceptSystemInvitation: unavailable,
  }, 0, { index: Buffer.alloc(0), assets: new Map() }, cells);
  t.after(web.close);
  const post = (path: string, body: object, cookie = "") => fetch(web.origin + "/api/" + path, {
    method: "POST", headers: { Origin: web.origin, "Content-Type": "application/json", Cookie: cookie }, body: JSON.stringify(body),
  });

  const confirmed = await post("group/reauthenticate", { challenge: "email", password: "fictional" });
  assert.deepEqual(await confirmed.json(), { location: organization + "#group-confirmed" });
  assert.equal(confirmed.headers.get("set-cookie"), null);

  const callback = await fetch(web.origin + "/api/group/callback", { redirect: "manual" });
  assert.equal(callback.headers.get("location"), table + "#group-confirmed");
  assert.equal(callback.headers.get("set-cookie"), null);
  assert.equal((await post("group/reauthenticate", {
    challenge: "email", password: "fictional", location: "//untrusted.example.test",
  })).status, 400);
});
