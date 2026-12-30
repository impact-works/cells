import assert from "node:assert/strict";
import { test } from "node:test";
import { createIdentity, Unavailable, VersionConflict, type IdentityOptions, type InvitationEmailStatus } from "@cells/application";
import { createJoinAccounts } from "@cells/host";
import { openMemoryStore } from "./memory.js";

const matt = { did: "did:plc:fictionalmatt" };
const email = "clara@example.test";

function identity(options: Partial<IdentityOptions> = {}) {
  const attempts = new Map<string, InvitationEmailStatus>();
  return createIdentity({
    administratorDid: matt.did,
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

test("A refused submission leaves the Invitation pending with failed email", async () => {
  const matt = administrator({ async submit() { return "Failed"; } });
  const invitation = await matt.createInvitation(email);
  assert.equal(invitation.status, "Pending");
  assert.equal(invitation.emailStatus, "Failed");
  assert.equal(invitation.expiresAt, "2027-01-05T20:00:00.000Z");
});

test("An interrupted submission reports an unknown outcome without retrying", async () => {
  let submissions = 0;
  const matt = administrator({ async submit() { submissions++; throw new Error("fictional private link"); } });
  await assert.rejects(matt.createInvitation(email), { message: "Invitation email outcome is unknown" });
  assert.equal(submissions, 1);
  const [invitation] = await matt.listInvitations();
  assert.equal(invitation?.status, "Pending");
  assert.equal(invitation?.emailStatus, "Unknown");
});

test("An append failure prevents any submission", async () => {
  const matt = administrator({
    store: { ...openMemoryStore(), async append() { throw new VersionConflict(); } },
    async submit() { assert.fail("Email must wait for the Invitation to be recorded"); },
  });
  await assert.rejects(matt.createInvitation(email), VersionConflict);
  assert.deepEqual(await matt.listInvitations(), []);
});

test("Competing Invitations cannot create two Accounts for the same DID", async () => {
  const links: string[] = [];
  const service = identity({ async submit({ text }) { links.push(text.split("\n")[2]!); return "Sent"; } });
  const admin = service.forPrincipal(matt);
  await admin.createInvitation(email);
  await admin.createInvitation("second@example.test");
  const did = "did:plc:fictionalclara";
  const results = await Promise.allSettled(links.map((link) => service.acceptInvitation(link, did)));
  const accepted = results.filter((result) => result.status === "fulfilled");
  assert.equal(accepted.length, 1);
  assert.deepEqual(await service.findAccount(did), accepted[0]?.value);
  assert.equal((await admin.listInvitations()).filter(({ status }) => status === "Accepted").length, 1);
});

const bryan = { handle: "bryan.test", did: "did:plc:fictionalbryan" };

async function inviteBryan() {
  let link = "";
  const service = identity({ async submit({ text }) { link = text.split("\n")[2]!; return "Sent"; } });
  const admin = service.forPrincipal(matt);
  const { id } = await admin.createInvitation("bryan@example.test");
  return { service, admin, id, link };
}

for (const operation of ["reissueInvitation", "revokeInvitation"] as const) {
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
  test(`${status} Invitations cannot be reissued or revoked`, async () => {
    const { admin, service, id, link } = await inviteBryan();
    if (status === "Accepted") await service.acceptInvitation(link, bryan.did);
    else await admin.revokeInvitation(id);

    await assert.rejects(admin.reissueInvitation(id), Unavailable);
    await assert.rejects(admin.revokeInvitation(id), Unavailable);
    assert.equal((await admin.getInvitation(id)).status, status);
  });
}

test("An expired Invitation cannot be revoked", async () => {
  let now = new Date("2026-12-29T20:00:00Z");
  const admin = administrator({ now: () => now });
  const { id } = await admin.createInvitation("bryan@example.test");
  now = new Date("2027-01-05T20:00:00Z");

  await assert.rejects(admin.revokeInvitation(id), Unavailable);
  assert.equal((await admin.getInvitation(id)).status, "Expired");
});
