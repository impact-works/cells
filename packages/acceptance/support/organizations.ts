import assert from "node:assert/strict";
import { Unavailable } from "@cells/application";
import { OrganizationGiven as Given, OrganizationThen as Then, OrganizationWhen as When } from "./world.js";

type Person = "Clara" | "Bryan";
Given(/^(Clara|Bryan) signed in with (?:an identity hosted on the Cells PDS|a Bluesky identity) and has no Organizations$/, async function (person: Person) {
  await this.setup.signIn(person);
});
When("{word} creates an Organization by entering only {string}", async function (_: Person, name: string) {
  this.organizationId = await this.driver.create(name);
});
Then("{word} is the first Organization administrator of {string}", async function (person: Person, name: string) {
  assert.deepEqual(await this.driver.list(), [{ id: this.organizationId, name }]);
  await this.driver.checkAdministrator(person);
});
Then("{string} has no Databases", async function (name: string) {
  await this.driver.checkNoDatabases(this.organizationId);
  assert.deepEqual(await this.driver.list(), [{ id: this.organizationId, name }]);
});
When(/^(Clara|Bryan) signs out and signs back in with (?:an identity hosted on the Cells PDS|a Bluesky identity)$/, async function (person: Person) {
  await this.driver.returnAs(person);
});
Then("{word} can open the same {string} Organization", async function (person: Person, name: string) {
  assert.deepEqual(await this.driver.list(), [{ id: this.organizationId, name }]);
  await this.driver.checkNoDatabases(this.organizationId);
  await this.driver.checkAdministrator(person);
});
Given("the Group Host can create a Group but cannot create its private Space", function () { this.setup.fail(); });
When("Clara tries to create the Organization {string}", async function (name: string) {
  await assert.rejects(this.driver.create(name, true), /Space unavailable|Unavailable/);
});
Then('Cells tells her it could not finish setting up "Wildflower"', async function () {
  assert.deepEqual(await this.driver.list(), []);
});
Then("she still has no Organizations", async function () { assert.deepEqual(await this.driver.list(), []); });
Given("Clara created {string} and its Database {string}", async function (name: string, database: string) {
  this.created = await this.setup.create(name, database);
});
Given("Clara signed out", function () { this.setup.signOut(); });
Given("Cells has restarted", async function () { await this.setup.restart(); });
When("Clara signs back in with her email and password", async function () { await this.driver.signIn("Clara"); });
Then("she can reopen the same {string} Database from {string}", async function (name: string, organization: string) {
  assert.deepEqual(await this.driver.list(), [{ id: this.created.path.organizationId, name: organization }]);
  await this.driver.open(this.created.path, name);
});
Given("the original installation of Cells is offline", async function () {
  this.setup.signOut();
  await this.setup.stop();
});
Given("a fresh installation of Cells has no local knowledge of Wildflower or Clara", function () { this.setup.fresh(); });
When("it receives permission to read the Group and its private Space", async function () {
  this.discovered = await this.driver.readIndependently();
});
Then("it can open {string} from {string}", function (name: string, organization: string) {
  assert.equal(this.discovered.organization.name, organization);
  assert.equal(this.discovered.databases[0]?.name, name);
  assert.deepEqual(this.discovered.databases[0]?.tables, []);
});
Then("the Organization and Database have their original Cells IDs", function () {
  assert.equal(this.discovered.organization.id, this.created.path.organizationId);
  assert.equal(this.discovered.databases[0]?.id, this.created.path.databaseId);
});
Then("the Database history identifies Clara’s original Account as the one that created it", function () {
  assert.equal(this.discovered.databases[0]?.accountId, this.created.author.id);
});
Then("Wildflower’s private history links that Account to the identity Clara used", function () {
  assert.equal(this.discovered.databases[0]?.did, this.created.author.did);
});
Given("Matt is a System administrator with his own Account and no Organizations", async function () {
  await this.setup.signIn("Matt");
});
When("Matt tries to open {string} directly", async function (name: string) {
  await assert.rejects(this.driver.open(this.created.path, name, true), Unavailable);
});
Then("the Database is unavailable to him", async function () { assert.deepEqual(await this.driver.list(), []); });
Then('"Wildflower" is absent from his Organizations', async function () { assert.deepEqual(await this.driver.list(), []); });
