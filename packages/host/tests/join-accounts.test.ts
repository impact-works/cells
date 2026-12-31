import assert from "node:assert/strict";
import { once } from "node:events";
import { test, type TestContext } from "node:test";
import { createIdentity, Unavailable } from "@cells/application";
import { createJoinHttpServer, loopback } from "@cells/http";
import { openMemorySystemInvitationEmails, openMemoryStore } from "@cells/storage/memory";
import { createJoinAccounts } from "../src/identity.js";
import { createJoinSessions } from "../src/join-sessions.js";

const matt = { did: "did:plc:fictionalmatt" };
const claraDid = "did:plc:fictionalclara";
const email = "clara@example.test";
const password = "fictional-password";

test("The PDS receives a fresh opaque handle when provisioning a long invited address", async (t) => {
  let link = "";
  const email = "christopher.long-plus-address+fictional-invitation@example.test";
  const identity = createIdentity({
    operatorDid: matt.did,
    origin: () => "http://127.0.0.1:4175",
    now: () => new Date("2026-12-29T20:00:00Z"),
    store: openMemoryStore(),
    emails: openMemorySystemInvitationEmails(),
    async submit({ text }) { link = text.split("\n")[2]!; return "Sent"; },
  });
  await identity.forPrincipal(matt).createSystemInvitation(email);
  const handles: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.equal(url, "http://127.0.0.1:2583/xrpc/com.atproto.server.createAccount");
    const payload = JSON.parse(String(options.body));
    assert.equal(payload.email, email);
    assert.equal(payload.password, password);
    handles.push(payload.handle);
    return handles.length === 1 ? new Response(null, { status: 400 })
      : Response.json({ did: claraDid, handle: payload.handle });
  });
  const accounts = createJoinAccounts(identity);
  await accounts.inspectSystemInvitation(link);
  assert.deepEqual(handles, []);
  await assert.rejects(accounts.acceptSystemInvitation(link, password), Unavailable);
  await accounts.acceptSystemInvitation(link, password);
  assert.equal(handles.length, 2);
  for (const handle of handles) assert.match(handle, /^[a-z0-9](?:[a-z0-9-]{0,16}[a-z0-9])?\.test$/);
  assert.notEqual(handles[0], handles[1]);
  assert.equal((await identity.findAccount(claraDid))?.did, claraDid);
});

async function fixture(t: TestContext, failure?: "provider" | "commit" | "expiry") {
  let origin = "";
  let link = "";
  let time = Date.parse("2026-12-29T20:00:00Z");
  const now = () => new Date(time);
  const memory = openMemoryStore();
  const identity = createIdentity({
    operatorDid: matt.did, origin: () => origin, now, emails: openMemorySystemInvitationEmails(),
    store: {
      ...memory,
      async append(stream, version, event) {
        await memory.append(stream, version, event);
        if (failure === "commit" && event.type === "SystemInvitationAccepted") throw new Error("Lost append reply");
      },
    },
    async submit({ text }) { link = text.split("\n")[2]!; return "Sent"; },
  });
  let handle: string | undefined;
  let signedInDid = claraDid;
  let creates = 0;
  const fetchWeb = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    const root = "http://127.0.0.1:2583/xrpc/com.atproto.server.";
    if (!url.startsWith(root)) return fetchWeb(url, options);
    const payload = JSON.parse(String(options.body));
    assert.equal(options.redirect, "error");
    if (url === root + "createAccount") {
      creates++;
      handle = payload.handle;
      assert.deepEqual(payload, { email, handle, password });
      if (failure === "provider") throw new Error("Lost provider reply");
      if (failure === "expiry") time += 7 * 24 * 60 * 60 * 1000;
    } else {
      assert.equal(url, root + "createSession");
      assert.deepEqual(payload, { identifier: email, password });
    }
    return Response.json({ did: signedInDid, handle: handle ?? "clara.test", accessJwt: "fictional-provider-token" });
  });

  const accounts = createJoinAccounts(identity);
  const diagnostics: string[] = [];
  const server = createJoinHttpServer(createJoinSessions(accounts.verifyConnection, now), accounts,
    { index: Buffer.alloc(0), assets: new Map() }, (_transport, operation) => diagnostics.push(operation));
  server.listen(0, loopback);
  await once(server, "listening");
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  origin = `http://${loopback}:${address.port}`;

  function send(path: string, body?: object, cookie?: string) {
    const headers: Record<string, string> = { Origin: origin };
    if (body) headers["Content-Type"] = "application/json";
    if (cookie) headers.Cookie = cookie;
    return fetchWeb(origin + path, { headers, ...(body && { method: "POST", body: JSON.stringify(body) }) });
  }
  return {
    issue: () => identity.forPrincipal(matt).createSystemInvitation(email),
    send, diagnostics, memory,
    useUnknownDid: () => { signedInDid = "did:plc:fictionalunknown"; },
    accept: () => send("/api/join/accept", { link, password }),
    creates: () => creates,
  };
}

for (const failure of ["provider", "commit", "expiry"] as const) {
  test(`Email signup issues no session on ${failure}`, async (t) => {
    const web = await fixture(t, failure);
    const invitation = await web.issue();
    const response = await web.accept();
    assert.equal(response.status, failure === "expiry" ? 403 : 500);
    assert.equal(response.headers.get("set-cookie"), null);
    assert.deepEqual(await response.json(), { error: "Could not join Cells" });
    assert.equal(web.creates(), 1);
    assert.deepEqual(web.diagnostics, failure === "expiry" ? [] : ["/api/join/accept"]);
    const { version } = await web.memory.read(`SystemInvitation-${invitation.id}`);
    assert.equal(version, failure === "commit" ? 2n : 1n);
  });
}

test("Only a known DID starts a browser session and sign-out invalidates its cookie", async (t) => {
  const web = await fixture(t);
  const credentials = { email, password };
  const attempt = await web.send("/api/session/sign-in", credentials);
  assert.equal(attempt.status, 403);
  assert.equal(attempt.headers.get("set-cookie"), null);
  assert.deepEqual(await web.memory.listStreams(""), []);

  await web.issue();
  const accepted = await web.accept();
  assert.equal(accepted.status, 200);
  const account = await accepted.json();
  const joinedCookie = accepted.headers.get("set-cookie")?.split(";")[0];
  assert.ok(joinedCookie);
  assert.deepEqual(account, { id: account.id, email, organizations: [] });
  assert.deepEqual(await (await web.send("/api/account")).json(), { account: null });
  assert.deepEqual(await (await web.send("/api/account", undefined, joinedCookie)).json(), { account });
  await web.send("/api/session/sign-out", {}, joinedCookie);
  assert.deepEqual(await (await web.send("/api/account", undefined, joinedCookie)).json(), { account: null });

  const returned = await web.send("/api/session/sign-in", credentials);
  assert.equal(returned.status, 200);
  const returnedCookie = returned.headers.get("set-cookie")?.split(";")[0];
  assert.ok(returnedCookie);
  assert.notEqual(returnedCookie, joinedCookie);
  assert.deepEqual(await returned.json(), account);
  assert.equal(web.creates(), 1);

  web.useUnknownDid();
  const wrongDid = await web.send("/api/session/sign-in", credentials);
  assert.equal(wrongDid.status, 403);
  assert.equal(wrongDid.headers.get("set-cookie"), null);
});
