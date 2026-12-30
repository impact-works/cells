import assert from "node:assert/strict";
import { test } from "node:test";
import { createIdentity } from "@cells/application";
import { createJoinAccounts, createJoinSessions, listenJoinWeb } from "@cells/host";
import { openMemoryInvitationEmails, openMemoryStore } from "@cells/storage/memory";

test("The default existing-account provider sends only the demo credentials to the loopback PDS", async (t) => {
  const identity = createIdentity({
    store: openMemoryStore(), emails: openMemoryInvitationEmails(), administratorDid: "did:plc:fictionalmatt",
    now: () => new Date("2026-12-29T20:00:00Z"), origin: () => "http://127.0.0.1:4175",
    async submit() { return "Sent"; },
  });
  const did = "did:plc:fictionalbryan";
  const handle = "bryan.test";
  const password = "cells-demo-bryan";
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
    store: openMemoryStore(), administratorDid: matt.did, now, origin: () => origin,
    emails: openMemoryInvitationEmails(),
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
  const invitation = await identity.forPrincipal(matt).createInvitation("bryan@example.test");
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
  assert.equal((await identity.forPrincipal(matt).getInvitation(invitation.id)).status, "Pending");

  providerIdentity = bryan;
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
  assert.equal(returnedReview.handle, providerIdentity.handle);
  const returned = await send("/api/identity/confirm", { review: returnedReview.review }, returning);
  assert.equal(returned.status, 200);
  const session = cookiePair(returned, "cells_join_session");
  assert.ok(session);
  const { account } = await (await send("/api/account", undefined, session)).json();
  assert.deepEqual(account, { ...original, handle: providerIdentity.handle, organizations: [] });
});
