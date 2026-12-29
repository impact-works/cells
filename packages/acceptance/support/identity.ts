import assert from "node:assert/strict";
import { claraEmail } from "./join.js";
import { JoinGiven as Given, JoinThen as Then, JoinWhen as When } from "./world.js";

Given("Matt is the configured System administrator", function () {
  this.setup.configureAdministrator();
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
