import assert from "node:assert/strict";
import { test } from "node:test";
import { createIdentity, Unavailable, VersionConflict, type IdentityOptions, type SystemInvitationEmailStatus } from "@cells/application";
import { createJoinAccounts } from "@cells/host";
import { openMemoryStore } from "./memory.js";

const matt = { did: "did:plc:fictionalmatt" };
const email = "clara@example.test";

function identity(options: Partial<IdentityOptions> = {}) {
  const attempts = new Map<string, SystemInvitationEmailStatus>();
  return createIdentity({
    operatorDid: matt.did,
    store: openMemoryStore(),
    now: () => new Date("2026-12-29T20:00:00Z"),
    origin: () => "http://127.0.0.1:4175",
    emails: {
      async read(id, issue) { return attempts.get(`${id}/${issue}`); },
      async record(id, issue, status) { attempts.set(`${id}/${issue}`, status); },
    },
    async submit() { return "Sent"; },
    ...options,
  });
}

const administrator = (options?: Partial<IdentityOptions>) => identity(options).forPrincipal(matt);

test("Concurrent first sign-ins for the configured DID create one Account", async () => {
  const store = openMemoryStore();
  const first = identity({ store });
  const second = identity({ store });
  assert.equal(await first.findAccount(matt.did), undefined);

  const accounts = await Promise.all([first.signIn(matt.did), second.signIn(matt.did)]);

  assert.ok(accounts[0]?.id);
  assert.equal(accounts[0].did, matt.did);
  assert.deepEqual(accounts[1], accounts[0]);
  assert.deepEqual(await first.forPrincipal(matt).listSystemInvitations(), []);
});

test("An invited Account is reused after its DID becomes the configured operator", async () => {
  const store = openMemoryStore();
  const clara = { did: "did:plc:fictionalclara" };
  let link = "";
  const service = identity({ store, async submit({ text }) { link = text.split("\n")[2]!; return "Sent"; } });
  await service.forPrincipal(matt).createSystemInvitation(email);
  const invited = await service.acceptSystemInvitation(link, clara.did);
  const changed = identity({ store, operatorDid: clara.did });

  assert.deepEqual(await changed.signIn(clara.did), invited);
  assert.equal((await changed.forPrincipal(clara).listSystemInvitations())[0]?.status, "Accepted");
});

test("A System invitation and first operator sign-in cannot create separate Accounts", async () => {
  let link = "";
  const service = identity({ async submit({ text }) { link = text.split("\n")[2]!; return "Sent"; } });
  const admin = service.forPrincipal(matt);
  await admin.createSystemInvitation("matt@example.test");

  const [accepted, returned] = await Promise.all([
    service.acceptSystemInvitation(link, matt.did), service.signIn(matt.did),
  ]);

  assert.deepEqual(returned, accepted);
  assert.deepEqual(await service.findAccount(matt.did), accepted);
});

test("An uncertain Account save returns the Account that was recorded", async () => {
  const store = openMemoryStore();
  const service = identity({ store: { ...store, async append(...args) {
    await store.append(...args);
    throw new Error("Commit result interrupted");
  } } });

  assert.deepEqual(await service.signIn(matt.did), await service.findAccount(matt.did));
});

test("A refused submission leaves the System invitation pending with failed email", async () => {
  const matt = administrator({ async submit() { return "Failed"; } });
  const invitation = await matt.createSystemInvitation(email);
  assert.equal(invitation.status, "Pending");
  assert.equal(invitation.emailStatus, "Failed");
  assert.equal(invitation.expiresAt, "2027-01-05T20:00:00.000Z");
});

test("An interrupted submission reports an unknown outcome without retrying", async () => {
  let submissions = 0;
  const matt = administrator({ async submit() { submissions++; throw new Error("fictional private link"); } });
  await assert.rejects(matt.createSystemInvitation(email), { message: "System invitation email outcome is unknown" });
  assert.equal(submissions, 1);
  const [invitation] = await matt.listSystemInvitations();
  assert.equal(invitation?.status, "Pending");
  assert.equal(invitation?.emailStatus, "Unknown");
});

test("An append failure prevents any submission", async () => {
  const matt = administrator({
    store: { ...openMemoryStore(), async append() { throw new VersionConflict(); } },
    async submit() { assert.fail("Email must wait for the System invitation to be recorded"); },
  });
  await assert.rejects(matt.createSystemInvitation(email), VersionConflict);
  assert.deepEqual(await matt.listSystemInvitations(), []);
});

test("Competing System invitations cannot create two Accounts for the same DID", async () => {
  const links: string[] = [];
  const service = identity({ async submit({ text }) { links.push(text.split("\n")[2]!); return "Sent"; } });
  const admin = service.forPrincipal(matt);
  await admin.createSystemInvitation(email);
  await admin.createSystemInvitation("second@example.test");
  const did = "did:plc:fictionalclara";
  const results = await Promise.allSettled(links.map((link) => service.acceptSystemInvitation(link, did)));
  const accepted = results.filter((result) => result.status === "fulfilled");
  assert.equal(accepted.length, 1);
  assert.deepEqual(await service.findAccount(did), accepted[0]?.value);
  assert.equal((await admin.listSystemInvitations()).filter(({ status }) => status === "Accepted").length, 1);
});

const bryan = { handle: "bryan.test", did: "did:plc:fictionalbryan" };

async function inviteBryan() {
  let link = "";
  const service = identity({ async submit({ text }) { link = text.split("\n")[2]!; return "Sent"; } });
  const admin = service.forPrincipal(matt);
  const { id } = await admin.createSystemInvitation("bryan@example.test");
  return { service, admin, id, link };
}

test("After an operator change the original Account still signs in without invitation permissions", async () => {
  const store = openMemoryStore();
  let link = "";
  const service = identity({ store, async submit({ text }) { link = text.split("\n")[2]!; return "Sent"; } });
  const original = await service.signIn(matt.did);
  const invitation = await service.forPrincipal(matt).createSystemInvitation(email);
  assert.ok(link);
  const changed = identity({ store, operatorDid: bryan.did });

  assert.deepEqual(await changed.signIn(matt.did), original);
  await assert.rejects(changed.signIn("did:plc:unknown"), Unavailable);
  assert.equal(await changed.findAccount("did:plc:unknown"), undefined);
  const formerOperator = changed.forPrincipal(matt);
  await assert.rejects(formerOperator.listSystemInvitations(), Unavailable);
  await assert.rejects(formerOperator.getSystemInvitation(invitation.id), Unavailable);
  await assert.rejects(formerOperator.createSystemInvitation("nina@example.test"), Unavailable);
  await assert.rejects(formerOperator.reissueSystemInvitation(invitation.id), Unavailable);
  await assert.rejects(formerOperator.revokeSystemInvitation(invitation.id), Unavailable);
  assert.equal((await changed.forPrincipal(bryan).listSystemInvitations())[0]?.status, "Pending");
});

for (const operation of ["reissueSystemInvitation", "revokeSystemInvitation"] as const) {
  test(`A confirmed provider identity cannot use an old link after ${operation}`, async () => {
    const { service, admin, id, link } = await inviteBryan();
    const issuer = "https://provider.example.test";
    const accounts = createJoinAccounts(service, {
      oauth: {
        async start() { return { url: new URL(issuer + "/authorize"), issuer, state: "fictional-state", did: bryan.did }; },
        async complete() { return bryan; },
      },
    });
    const browser = "bryan-browser";
    await accounts.existing.start(browser, { kind: "join", link }, { handle: bryan.handle });
    await accounts.existing.callback(browser, new URLSearchParams({ iss: issuer, state: "fictional-state", code: "fictional-code" }));
    const { review, did } = accounts.existing.review(browser);
    assert.equal(did, bryan.did);

    await admin[operation](id);

    await assert.rejects(accounts.existing.confirm(browser, review), Unavailable);
    assert.equal(await service.findAccount(bryan.did), undefined);
  });
}

for (const status of ["Accepted", "Revoked"] as const) {
  test(`${status} SystemInvitations cannot be reissued or revoked`, async () => {
    const { admin, service, id, link } = await inviteBryan();
    if (status === "Accepted") await service.acceptSystemInvitation(link, bryan.did);
    else await admin.revokeSystemInvitation(id);

    await assert.rejects(admin.reissueSystemInvitation(id), Unavailable);
    await assert.rejects(admin.revokeSystemInvitation(id), Unavailable);
    assert.equal((await admin.getSystemInvitation(id)).status, status);
  });
}

test("An expired System invitation cannot be revoked", async () => {
  let now = new Date("2026-12-29T20:00:00Z");
  const admin = administrator({ now: () => now });
  const { id } = await admin.createSystemInvitation("bryan@example.test");
  now = new Date("2027-01-05T20:00:00Z");

  await assert.rejects(admin.revokeSystemInvitation(id), Unavailable);
  assert.equal((await admin.getSystemInvitation(id)).status, "Expired");
});
