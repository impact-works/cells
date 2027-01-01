import assert from "node:assert/strict";
import { bryan, claraEmail, matt } from "./join.js";
import { JoinGiven as Given, JoinThen as Then, JoinWhen as When } from "./world.js";

Given("Matt is the configured System operator", async function () {
  await this.setup.configureSystemOperator();
});

Given("nobody has joined Cells", async function () {
  await this.setup.assertEmpty();
});

When("Matt signs in with his AT Protocol account", async function () {
  await this.driver.mattSignIn();
});

Then("Matt sees his Account with no Organizations", async function () {
  const account = await this.driver.mattAccount();
  assert.ok(account?.id, "Matt should have an Account after confirming");
  assert.equal(account.did, matt.did);
  assert.deepEqual(account.organizations, []);
});

When("Matt invites Clara to Cells", async function () {
  await this.driver.invite(claraEmail);
});

Then("Clara receives one personal System invitation in the test inbox", function () {
  const { inbox } = this;
  assert.equal(inbox.messages.length, 1);
  assert.equal(inbox.messages[0]?.email, claraEmail);
  assert.match(inbox.messages[0]!.text, /https?:\/\/127\.0\.0\.1:\d+\/join\//);
  assert.match(inbox.messages[0]!.text, /do not forward/i);
});

Then("Matt sees a pending System invitation with email status {string}", async function (emailStatus: string) {
  const invitations = await this.driver.invitations();
  assert.deepEqual(invitations.map(({ email, status, emailStatus }) => ({ email, status, emailStatus })), [
    { email: claraEmail, status: "Pending", emailStatus },
  ]);
});

Given("Clara administers the Wildflower Organization", async function () {
  await this.setup.claraAdministersWildflower();
});

When("Clara tries to invite Nina to Cells", async function () {
  await this.driver.claraInvites("nina@example.test");
});

Then("her System invitation is refused", function () {
  assert.equal(this.driver.claraInvitationRefused(), true);
});

Then("Matt sees only Clara's accepted System invitation", async function () {
  const invitations = await this.driver.invitations();
  assert.deepEqual(invitations.map(({ email, status, emailStatus }) => ({ email, status, emailStatus })), [
    { email: claraEmail, status: "Accepted", emailStatus: "Sent" },
  ]);
});

Then("the test inbox still contains only Clara's System invitation", function () {
  assert.deepEqual(this.inbox.messages.map(message => message.email), [claraEmail]);
});

Given("Clara has a pending System invitation from Matt", async function () {
  await this.setup.inviteClara();
});

When("Clara accepts with her invited email and a password", async function () {
  await this.driver.acceptClaraSystemInvitation();
});

Then("Clara sees her email on her Account with no Organizations", async function () {
  const account = await this.driver.claraAccount();
  assert.ok(account, "Clara should have an Account after confirming");
  assert.ok(account.id);
  assert.equal(account.email, claraEmail);
  assert.deepEqual(account.organizations, []);
});

Then("Matt sees that Clara accepted the System invitation", async function () {
  assert.equal(await this.driver.claraSystemInvitationStatus(), "Accepted");
});

Then("the same link cannot be used again", async function () {
  await this.driver.rejectUsedClaraLink();
});

Given("Clara joined with email and signed out", async function () {
  this.originalAccount = await this.setup.claraJoined();
});

When("Clara signs in with her email and password", async function () {
  await this.driver.claraSignIn();
});

Then("she returns to her original Account and sees her email without a System invitation", async function () {
  const returned = await this.driver.claraAccount();
  assert.ok(returned, "Clara should have an Account after signing in");
  assert.equal(returned.email, claraEmail);
  assert.equal(returned.id, this.originalAccount);
});

Given(/^(?:Bryan has a pending System invitation|Matt invited Bryan to Cells)$/, async function () {
  await this.setup.inviteBryan();
});

When("Bryan signs in with an existing AT Protocol account and cancels before accepting", async function () {
  await this.driver.cancelBryanReview();
});

Then("his System invitation is still pending", async function () {
  assert.equal(await this.driver.bryanSystemInvitationStatus(), "Pending");
});

When("Bryan opens it again and accepts with his chosen account", async function () {
  await this.driver.acceptBryanSystemInvitation();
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

Then("he returns to his original Account without a System invitation", async function () {
  const account = await this.driver.bryanAccount();
  assert.ok(account, "Bryan should have an Account after signing in");
  assert.equal(account.id, this.originalAccount);
  assert.equal(account.did, bryan.did);
});

When("seven days pass without Bryan accepting", function () {
  this.driver.passSevenDays();
});

Then("Matt sees that the System invitation has expired", async function () {
  assert.equal(await this.driver.bryanSystemInvitationStatus(), "Expired");
  await this.driver.rejectOriginalBryanLink();
});

When("Matt reissues it", async function () {
  const replacement = await this.driver.reissueBryanSystemInvitation();
  assert.equal(replacement.status, "Pending");
  assert.equal(replacement.expiresAt, "2027-01-12T20:00:00.000Z");
  assert.equal(replacement.emailStatus, "Sent");
});

Then("only the replacement link lets Bryan join", async function () {
  await this.driver.rejectOriginalBryanLink();
  await this.driver.acceptBryanSystemInvitation();
  assert.equal((await this.driver.bryanAccount())?.did, bryan.did);
});

When("Matt revokes the System invitation", async function () {
  await this.driver.revokeBryanSystemInvitation();
});

Then("Bryan cannot join with that link", async function () {
  await this.driver.rejectOriginalBryanLink();
});

Then("Matt sees a revoked System invitation", async function () {
  assert.equal(await this.driver.bryanSystemInvitationStatus(), "Revoked");
});
