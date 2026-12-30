import assert from "node:assert/strict";
import { bryan, claraEmail } from "./join.js";
import { JoinGiven as Given, JoinThen as Then, JoinWhen as When } from "./world.js";

Given("Matt is the configured System administrator", async function () {
  await this.setup.configureAdministrator();
});

Given("nobody has joined Cells", async function () {
  await this.setup.assertEmpty();
});

When("Matt invites Clara to Cells", async function () {
  await this.driver.invite(claraEmail);
});

Then("Clara receives one personal Invitation in the test inbox", function () {
  const { inbox } = this;
  assert.equal(inbox.messages.length, 1);
  assert.equal(inbox.messages[0]?.email, claraEmail);
  assert.match(inbox.messages[0]!.text, /https?:\/\/127\.0\.0\.1:\d+\/join\//);
  assert.match(inbox.messages[0]!.text, /do not forward/i);
});

Then("Matt sees a pending Invitation with email status {string}", async function (emailStatus: string) {
  const invitations = await this.driver.invitations();
  assert.deepEqual(invitations.map(({ email, status, emailStatus }) => ({ email, status, emailStatus })), [
    { email: claraEmail, status: "Pending", emailStatus },
  ]);
});

Given("Clara has a pending Invitation from Matt", async function () {
  await this.setup.inviteClara();
});

When("Clara accepts with her invited email and a password", async function () {
  await this.driver.acceptClaraInvitation();
});

Then("Clara sees her email on her Account with no Organizations", async function () {
  const account = await this.driver.claraAccount();
  assert.ok(account, "Clara should have an Account after confirming");
  assert.ok(account.id);
  assert.equal(account.email, claraEmail);
  assert.deepEqual(account.organizations, []);
});

Then("Matt sees that Clara accepted the Invitation", async function () {
  assert.equal(await this.driver.claraInvitationStatus(), "Accepted");
});

Then("the same link cannot be used again", async function () {
  assert.equal(await this.driver.claraLinkIsUsable(), false);
});

Given("Clara joined with email and signed out", async function () {
  this.originalAccount = await this.setup.claraJoined();
});

When("Clara signs in with her email and password", async function () {
  await this.driver.claraSignIn();
});

Then("she returns to her original Account and sees her email without an Invitation", async function () {
  const returned = await this.driver.claraAccount();
  assert.ok(returned, "Clara should have an Account after signing in");
  assert.equal(returned.email, claraEmail);
  const original = { id: this.originalAccount };
  assert.equal(returned.id, original.id);
});

Given(/^(?:Bryan has a pending Invitation|Matt invited Bryan to Cells)$/, async function () {
  await this.setup.inviteBryan();
});

When("Bryan signs in with an existing AT Protocol account and cancels before accepting", async function () {
  await this.driver.cancelBryanReview();
});

Then("his Invitation is still pending", async function () {
  assert.equal(await this.driver.bryanInvitationStatus(), "Pending");
});

When("Bryan opens it again and accepts with his chosen account", async function () {
  await this.driver.acceptBryanInvitation();
});

Then("Bryan sees his Account with no Organizations", async function () {
  const account = await this.driver.bryanAccount();
  assert.ok(account, "Bryan should have an Account after confirming");
  assert.ok(account.id);
  assert.equal(account.did, bryan.did);
  assert.deepEqual(account.organizations, []);
  this.originalAccount = account.id;
});

When("he signs out and signs back in with that account", async function () {
  await this.driver.bryanReturn();
});

Then("he returns to his original Account without an Invitation", async function () {
  const account = await this.driver.bryanAccount();
  assert.ok(account, "Bryan should have an Account after signing in");
  assert.equal(account.id, this.originalAccount);
  assert.equal(account.did, bryan.did);
});

When("seven days pass without Bryan accepting", function () {
  this.driver.passSevenDays();
});

Then("Matt sees that the Invitation has expired", async function () {
  assert.equal(await this.driver.bryanInvitationStatus(), "Expired");
  await this.driver.rejectOriginalBryanLink();
});

When("Matt reissues it", async function () {
  const replacement = await this.driver.reissueBryanInvitation();
  assert.equal(replacement.status, "Pending");
  assert.equal(replacement.expiresAt, "2027-01-12T20:00:00.000Z");
  assert.equal(replacement.emailStatus, "Sent");
});

Then("only the replacement link lets Bryan join", async function () {
  await this.driver.rejectOriginalBryanLink();
  await this.driver.acceptBryanInvitation();
  assert.equal((await this.driver.bryanAccount())?.did, bryan.did);
});

When("Matt revokes the Invitation", async function () {
  await this.driver.revokeBryanInvitation();
});

Then("Bryan cannot join with that link", async function () {
  await this.driver.rejectOriginalBryanLink();
});

Then("Matt sees a revoked Invitation", async function () {
  assert.equal(await this.driver.bryanInvitationStatus(), "Revoked");
});
