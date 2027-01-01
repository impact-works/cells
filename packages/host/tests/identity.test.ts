import assert from "node:assert/strict";
import dns from "node:dns/promises";
import { test } from "node:test";
import { createIdentity } from "@cells/application";
import { createExistingOAuth, createJoinAccounts, createJoinSessions, listenJoinWeb } from "@cells/host";
import { openMemorySystemInvitationEmails, openMemoryStore } from "@cells/storage/memory";

test("The OAuth client uses the loopback redirect and verifies a subject with only the atproto scope", async (t) => {
  const handle = "bryan.example.test";
  const did = `did:web:${handle}`;
  const issuer = "https://auth.example.test";
  const pds = "https://pds.example.test";
  const redirect = "http://127.0.0.1:4175/api/identity/callback";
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
      case "https://bsky.social/.well-known/oauth-protected-resource":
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
  const bluesky = await provider.oauth.start();
  assert.equal(bluesky.did, undefined);
  const attempt = await provider.oauth.start(handle);
  assert.equal(attempt.issuer, issuer);
  assert.equal(attempt.did, did);
  assert.equal(attempt.url.origin + attempt.url.pathname, issuer + "/authorize");
  assert.equal(authorizations.length, 2);
  assert.equal(authorizations[0]!.get("login_hint"), null);
  const authorization = authorizations[1]!;
  assert.equal(authorization.get("login_hint"), handle);
  for (const [request, { state }] of [[authorizations[0]!, bluesky], [authorization, attempt]] as const) {
    assert.equal(request.get("scope"), "atproto");
    assert.equal(request.get("redirect_uri"), redirect);
    assert.equal(request.get("state"), state);
  }
  assert.deepEqual(await provider.oauth.complete(new URLSearchParams({
    state: attempt.state, iss: issuer, code: "fictional-code",
  })), { did, handle });
});

test("The default existing-account provider sends only the local credentials to the loopback PDS", async (t) => {
  const identity = createIdentity({
    store: openMemoryStore(), emails: openMemorySystemInvitationEmails(), operatorDid: "did:plc:fictionalmatt",
    now: () => new Date("2026-12-29T20:00:00Z"), origin: () => "http://127.0.0.1:4175",
    async submit() { return "Sent"; },
  });
  const did = "did:plc:fictionalbryan";
  const handle = "bryan.test";
  const password = "cells-local-bryan";
  const pds = t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.equal(url, "http://127.0.0.1:2583/xrpc/com.atproto.server.createSession");
    assert.equal(options.redirect, "error");
    assert.deepEqual(JSON.parse(String(options.body)), { identifier: handle, password });
    return Response.json({ did, handle, accessJwt: "fictional-provider-token" });
  });
  const { existing } = createJoinAccounts(identity);
  await assert.rejects(existing.start("browser", { kind: "return" }, { handle: "external.example.org", password }));
  assert.equal(pds.mock.callCount(), 0);
  await existing.start("browser", { kind: "return" }, { handle, password });
  const review = existing.review("browser");
  assert.deepEqual(review, { did, handle, kind: "return", review: review.review });
  assert.equal(pds.mock.callCount(), 1);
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
