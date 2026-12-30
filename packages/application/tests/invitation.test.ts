import assert from "node:assert/strict";
import { test } from "node:test";
import { createIdentity, VersionConflict, type IdentityOptions, type InvitationEmailStatus } from "@cells/application";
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
