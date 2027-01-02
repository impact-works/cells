import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import dns from "node:dns/promises";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createIdentity } from "@cells/application";
import { createExistingOAuth, createJoinAccounts, createJoinSessions, listenJoinWeb } from "@cells/host";
import { openMemorySystemInvitationEmails, openMemoryStore } from "@cells/storage/memory";
import { openSQLiteJoinStore } from "@cells/storage/sqlite";
import { organizations } from "../src/organizations.js";
import { proofOf, withProof } from "../src/personal-proof.js";

test("The operator keeps the Account and Organization from first sign-in after reopening Cells", async (t) => {
  const matt = { did: "did:plc:fictionalmatt", handle: "admin.test" };
  const root = await mkdtemp(join(tmpdir(), "cells-operator-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = join(root, "join.sqlite");
  const issuer = "https://provider.example.test";
  const proof = async () => "fictional-proof";
  const history = openMemoryStore();
  const groups = {
    async setup(_file: string, name: string, did: string) {
      assert.equal(name, "NCLT");
      assert.equal(did, matt.did);
      return "private";
    },
    async connect() { return history; },
  };
  const organizationId = randomUUID();
  async function open() {
    const store = await openSQLiteJoinStore(file);
    const identity = createIdentity({ store, emails: store.emails, operatorDid: matt.did,
      origin: () => "http://127.0.0.1:4175", now: () => new Date(),
      async submit() { assert.fail("Signing in should send no email"); },
    });
    const accounts = createJoinAccounts(identity, { oauth: {
      async start() { return { url: new URL(issuer + "/authorize"), state: "fictional-state", issuer, did: matt.did }; },
      async complete() { return withProof({ ...matt }, proof); },
    } });
    async function review() {
      await accounts.existing.start("matt-browser", { kind: "return" }, { handle: matt.handle });
      await accounts.existing.callback("matt-browser", new URLSearchParams({ iss: issuer, state: "fictional-state", code: "fictional-code" }));
      return accounts.existing.review("matt-browser");
    }
    async function confirm() {
      const result = await accounts.existing.confirm("matt-browser", (await review()).review);
      assert.equal(result.kind, "return");
      assert.equal(result.account.did, matt.did);
      assert.equal(proofOf(result.account), proof);
      return result.account;
    }
    return { identity, accounts, review, confirm, [Symbol.asyncDispose]: store.close };
  }

  let firstId: string;
  {
    await using first = await open();
    const review = await first.review();
    first.accounts.existing.cancel("matt-browser", review.review);
    assert.equal(await first.identity.findAccount(matt.did), undefined);
    const account = await first.confirm();
    firstId = account.id;
    assert.ok(firstId);
    await using workspace = await organizations(root, groups);
    const cells = workspace.forAccount(account, proofOf(account));
    assert.deepEqual(await cells.query({ type: "ListOrganizations" }), { type: "ListOrganizations", organizations: [] });
    await cells.execute({ type: "CreateOrganization", id: organizationId, name: "NCLT" });
  }
  await using reopened = await open();
  const returned = await reopened.confirm();
  assert.equal(returned.id, firstId);
  await using workspace = await organizations(root, groups);
  assert.deepEqual(await workspace.forAccount(returned).query({ type: "ListOrganizations" }), {
    type: "ListOrganizations", organizations: [{ id: organizationId, name: "NCLT" }],
  });
  assert.deepEqual(await reopened.identity.forPrincipal(matt).listSystemInvitations(), []);
});

for (const origin of ["http://127.0.0.1:4175", "https://cells.social"]) {
  test(`Public OAuth at ${origin} verifies a subject with only the atproto scope`, t => verifyPublicOAuth(t, origin));
}

async function verifyPublicOAuth(t: import("node:test").TestContext, origin: string) {
  const handle = "bryan.fictional-provider.com";
  const did = `did:web:${handle}`;
  const issuer = "https://auth.example.test";
  const pds = "https://pds.example.test";
  const redirect = origin + "/api/identity/callback";
  const authorizations: URLSearchParams[] = [];
  t.mock.method(dns, "resolveTxt", async () => []);
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    assert.ok(init && "dispatcher" in init, "HTTP discovery and OAuth use the guarded fetch");
    const request = new Request(input, init);
    const target = new URL(request.url);
    switch (request.url) {
      case `https://${handle}/.well-known/atproto-did`: return new Response(did);
      case `https://${handle}/.well-known/did.json`:
        return Response.json({
          id: did, alsoKnownAs: [`at://${handle}`],
          service: [{ id: "#atproto_pds", type: "AtprotoPersonalDataServer", serviceEndpoint: pds }],
        });
      case `${pds}/.well-known/oauth-protected-resource`:
        return Response.json({ resource: target.origin, authorization_servers: [issuer] });
      case `${issuer}/.well-known/oauth-authorization-server`:
        return Response.json({
          issuer, authorization_endpoint: `${issuer}/authorize`, token_endpoint: `${issuer}/token`,
          pushed_authorization_request_endpoint: `${issuer}/par`, client_id_metadata_document_supported: true,
          token_endpoint_auth_methods_supported: ["none"], dpop_signing_alg_values_supported: ["ES256"],
          authorization_response_iss_parameter_supported: true,
        });
      case `${issuer}/par`:
        assert.equal(request.method, "POST");
        assert.ok(request.headers.has("dpop"));
        authorizations.push(new URLSearchParams(await request.text()));
        return Response.json({ request_uri: "urn:ietf:params:oauth:request_uri:fictional", expires_in: 60 }, { status: 201 });
      case `${issuer}/token`: {
        const fields = new URLSearchParams(await request.text());
        assert.equal(fields.get("code"), "fictional-code");
        assert.equal(fields.get("redirect_uri"), redirect);
        assert.ok(fields.get("code_verifier"));
        return Response.json({ access_token: "fictional-token", token_type: "DPoP", sub: did, scope: "atproto" });
      }
      default: assert.fail("Unexpected OAuth request");
    }
  });
  await using provider = createExistingOAuth(redirect);
  const attempt = await provider.oauth.start(handle);
  assert.equal(attempt.issuer, issuer);
  assert.equal(attempt.did, did);
  assert.equal(attempt.url.origin + attempt.url.pathname, issuer + "/authorize");
  assert.equal(authorizations.length, 1);
  const authorization = authorizations[0]!;
  assert.equal(authorization.get("login_hint"), handle);
  assert.equal(authorization.get("scope"), "atproto");
  assert.equal(authorization.get("redirect_uri"), redirect);
  if (origin.startsWith("https:")) assert.equal(authorization.get("client_id"), origin + "/oauth/identity.json");
  assert.equal(authorization.get("state"), attempt.state);
  assert.deepEqual(await provider.oauth.complete(new URLSearchParams({
    state: attempt.state, iss: issuer, code: "fictional-code",
  })), { did, handle });
}

test("Local identity discovery keeps .test handles on the local provider", async (t) => {
  const redirect = "http://127.0.0.1:4175/api/identity/callback";
  const handle = "bryan.test";
  const did = "did:plc:abcdefghijklmnopqrstuvwx";
  const issuer = "http://localhost:2583";
  let authorizationEndpoint = issuer + "/oauth/authorize";
  let parEndpoint = issuer + "/oauth/par";
  const requests: string[] = [];
  t.mock.method(dns, "resolveTxt", async () => assert.fail("Local accounts do not use external DNS"));
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    requests.push(request.url);
    switch (request.url) {
      case issuer + "/xrpc/com.atproto.identity.resolveHandle?handle=" + handle:
        return Response.json({ did });
      case "http://127.0.0.1:2585/" + encodeURIComponent(did):
        return Response.json({ id: did, alsoKnownAs: ["at://" + handle],
          service: [{ id: "#atproto_pds", type: "AtprotoPersonalDataServer", serviceEndpoint: issuer }] });
      case issuer + "/.well-known/oauth-protected-resource":
        return Response.json({ resource: issuer, authorization_servers: [issuer] });
      case issuer + "/.well-known/oauth-authorization-server":
        return Response.json({
          issuer, authorization_endpoint: authorizationEndpoint, token_endpoint: issuer + "/oauth/token",
          pushed_authorization_request_endpoint: parEndpoint, client_id_metadata_document_supported: true,
          token_endpoint_auth_methods_supported: ["none"], dpop_signing_alg_values_supported: ["ES256"],
          authorization_response_iss_parameter_supported: true,
        });
      case issuer + "/oauth/par":
        assert.equal(request.redirect, "error");
        assert.equal(new URLSearchParams(await request.text()).get("login_hint"), handle);
        return Response.json({ request_uri: "urn:ietf:params:oauth:request_uri:fictional", expires_in: 60 }, { status: 201 });
      default: assert.fail("Unexpected local OAuth request " + request.url);
    }
  });
  await using provider = createExistingOAuth(redirect);
  const result = await provider.oauth.start(handle);
  assert.equal(result.issuer, issuer);
  assert.equal(result.did, did);
  assert.equal(result.url.origin + result.url.pathname, authorizationEndpoint);

  authorizationEndpoint = "http://127.0.0.1:8025/authorize";
  await using wrongEndpoint = createExistingOAuth(redirect);
  await assert.rejects(wrongEndpoint.oauth.start(handle));

  authorizationEndpoint = issuer + "/oauth/authorize";
  parEndpoint = "http://127.0.0.1:8025/par";
  await using wrongPar = createExistingOAuth(redirect);
  await assert.rejects(wrongPar.oauth.start(handle));
  assert.ok(!requests.includes(parEndpoint));
});

test("The same OAuth client looks up missing .test handles only locally and Bluesky handles publicly", async (t) => {
  const dnsRequests = t.mock.method(dns, "resolveTxt", async () => []);
  const requests: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL) => {
    const url = new Request(input).url;
    requests.push(url);
    if (url.startsWith("https://")) return new Response(null, { status: 404 });
    return Response.json({ error: "HandleNotFound" }, { status: 400 });
  });
  await using provider = createExistingOAuth("http://127.0.0.1:4175/api/identity/callback");
  await assert.rejects(provider.oauth.start("Missing.TEST"));
  assert.equal(dnsRequests.mock.callCount(), 0);
  assert.deepEqual(requests, ["http://localhost:2583/xrpc/com.atproto.identity.resolveHandle?handle=missing.test"]);

  await assert.rejects(provider.oauth.start("missing.bsky.social"));
  assert.equal(requests.at(-1), "https://missing.bsky.social/.well-known/atproto-did");
});

test("Only the initiating browser can confirm the verified provider identity", async (t) => {
  const matt = { did: "did:plc:fictionalmatt" };
  const bryan = { did: "did:plc:fictionalbryan", handle: "bryan.example.test" };
  const issuer = "https://fictional-provider.example.test";
  let providerIdentity = bryan;
  let state = "";
  let exchanges = 0;
  let link = "";
  const now = () => new Date("2026-12-29T20:00:00Z");
  let origin = "";
  const identity = createIdentity({
    store: openMemoryStore(), operatorDid: matt.did, now, origin: () => origin,
    emails: openMemorySystemInvitationEmails(),
    async submit({ text }) { link = text.split("\n")[2]!; return "Sent"; },
  });
  const accounts = createJoinAccounts(identity, {
    now,
    oauth: {
      async start(handle) {
        assert.equal(handle, providerIdentity.handle);
        state += "state";
        return { url: new URL(`/authorize?state=${state}`, issuer), state, issuer, did: bryan.did };
      },
      async complete() {
        exchanges++;
        return providerIdentity;
      },
    },
  });
  const web = await listenJoinWeb(createJoinSessions(accounts.verifyConnection, now), accounts, 0,
    { index: Buffer.alloc(0), assets: new Map() });
  t.after(web.close);
  origin = web.origin;
  const invitation = await identity.forPrincipal(matt).createSystemInvitation("bryan@example.test");
  const cookiePair = (response: Response, name: string) =>
    response.headers.getSetCookie().find((header) => header.startsWith(name + "="))?.split(";")[0];

  function send(path: string, body?: object, cookie?: string) {
    return fetch(origin + path, {
      redirect: "manual",
      headers: { Origin: origin, ...(cookie && { Cookie: cookie }), ...(body && { "Content-Type": "application/json" }) },
      ...(body && { method: "POST", body: JSON.stringify(body) }),
    });
  }

  async function start(kind: "join" | "return") {
    const response = await send("/api/identity/start", {
      kind, handle: bryan.handle, ...(kind === "join" && { link }),
    });
    assert.equal(response.status, 200, "An existing identity attempt can start");
    const attempt = cookiePair(response, "cells_identity_attempt");
    assert.ok(attempt);
    assert.match(response.headers.get("set-cookie")!, /HttpOnly; SameSite=Lax/);
    const { location } = await response.json();
    assert.equal(location, `${issuer}/authorize?state=${state}`);
    return attempt;
  }

  const callback = (cookie?: string, params = { state, iss: issuer }) =>
    send(`/api/identity/callback?${new URLSearchParams({ ...params, code: "fictional-code" })}`, undefined, cookie);
  const failed = async (response: Response) => {
    assert.equal(response.headers.get("location"), "/identity?failed");
    assert.equal(cookiePair(response, "cells_join_session"), undefined);
    assert.equal(await identity.findAccount(bryan.did), undefined);
  };

  assert.deepEqual(await (await send("/api/join/inspect", { link })).json(), { available: true });
  assert.equal((await send("/api/identity/start", { kind: "return", handle: bryan.handle, password: "test" })).status, 400);
  const attempt = await start("join");
  await failed(await callback());
  await failed(await callback(attempt, { state: "another-state", iss: issuer }));
  await failed(await callback(attempt, { state, iss: "https://another.example.test" }));
  assert.equal(exchanges, 0);
  assert.equal((await send("/api/identity/review", {}, attempt)).status, 403);

  // The signed-in DID has to match the identity resolved at the beginning of handle sign-in.
  providerIdentity = { ...bryan, did: "did:plc:fictionalsomeoneelse" };
  await failed(await callback(attempt));
  assert.equal(exchanges, 1);
  assert.equal((await identity.forPrincipal(matt).getSystemInvitation(invitation.id)).status, "Pending");

  providerIdentity = bryan;
  const firstVisit = await start("return");
  assert.equal((await send("/api/identity/review", {}, firstVisit)).status, 403);
  assert.equal((await callback(firstVisit)).headers.get("location"), "/identity");
  const firstReview = await (await send("/api/identity/review", {}, firstVisit)).json();
  assert.equal(firstReview.kind, "not-joined");
  const refused = await send("/api/identity/confirm", { review: firstReview.review }, firstVisit);
  assert.equal(refused.status, 403);
  assert.equal(cookiePair(refused, "cells_join_session"), undefined);
  assert.equal((await send("/api/identity/review", {}, firstVisit)).status, 403);
  assert.equal(await identity.findAccount(bryan.did), undefined);

  const retry = await start("join");
  assert.equal((await callback(retry)).headers.get("location"), "/identity");
  assert.equal((await callback(retry)).headers.get("location"), "/identity?failed");
  const { review } = await (await send("/api/identity/review", {}, retry)).json();
  assert.equal((await send("/api/identity/confirm", { review }, attempt)).status, 403);
  const accepted = await send("/api/identity/confirm", { review }, retry);
  assert.equal(accepted.status, 200);
  const original = await identity.findAccount(bryan.did);
  assert.ok(original);

  const returning = await start("return");
  providerIdentity = { ...bryan, handle: "bryan-renamed.example.test" };
  assert.equal((await callback(returning)).headers.get("location"), "/identity");
  const returnedReview = await (await send("/api/identity/review", {}, returning)).json();
  assert.equal(returnedReview.kind, "return");
  assert.equal(returnedReview.handle, providerIdentity.handle);
  const returned = await send("/api/identity/confirm", { review: returnedReview.review }, returning);
  assert.equal(returned.status, 200);
  const session = cookiePair(returned, "cells_join_session");
  assert.ok(session);
  const { account } = await (await send("/api/account", undefined, session)).json();
  assert.deepEqual(account, { ...original, handle: providerIdentity.handle, organizations: [] });
});
