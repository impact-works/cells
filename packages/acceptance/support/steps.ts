import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Given, Then, When, type CellsWorld, type SetupWorld } from "./world.js";

async function createDatabase(world: SetupWorld, name: string) {
  world.organizationId = await world.setup.createOrganization("Wildflower");
  world.databaseId = await world.setup.createDatabase({ organizationId: world.organizationId }, name);
}

async function createTable(world: SetupWorld, databaseName: string, tableName: string) {
  await createDatabase(world, databaseName);
  world.tableId = await world.setup.createTable(world.databasePath, tableName);
}

async function findDatabase(world: CellsWorld, organizationName: string, databaseName: string) {
  const organizations = await world.driver.listOrganizations();
  assert.deepEqual(organizations, [{ id: world.organizationId, name: organizationName }]);
  const databases = await world.driver.listDatabases({ organizationId: world.organizationId });
  assert.deepEqual(databases, [{ id: world.databaseId, name: databaseName }]);
  return world.databasePath;
}

Given("Clara has an Account with no Organizations", async function () {
  assert.deepEqual(await this.setup.listOrganizations(), []);
});

When("Clara creates the Organization {string}", async function (name: string) {
  this.organizationId = await this.driver.createOrganization(name);
});

When("she creates the Database {string} in {string}", async function (name: string, organization: string) {
  assert.equal(organization, "Wildflower");
  this.databaseId = await this.driver.createDatabase({ organizationId: this.organizationId }, name);
});

Then("she can open {string} from {string}", async function (name: string, organization: string) {
  const path = await findDatabase(this, organization, name);
  assert.deepEqual(await this.driver.listTables(path), []);
});

Given("Clara administers Wildflower’s {string} Database", async function (name: string) {
  await createDatabase(this, name);
});

When("she creates the Table {string}", async function (name: string) {
  this.tableId = await this.driver.createTable(this.databasePath, name);
});

Then("{string} is empty and has a single Text Field called {string}", async function (name: string, fieldName: string) {
  const tables = await this.driver.listTables(this.databasePath);
  assert.deepEqual(tables, [{ id: this.tableId, name }]);
  const empty = await this.openTable();
  const [field] = empty.fields;
  assert.ok(field?.id);
  assert.deepEqual(empty.fields, [{ id: field.id, name: fieldName, type: "Text" }]);
  assert.deepEqual(empty.records, []);
});

Given("Clara has an empty {string} Table in Wildflower’s {string} Database", async function (table: string, database: string) {
  await createTable(this, database, table);
});

When("she adds a Kid named {string}", async function (name: string) {
  this.recordId = await this.driver.addRecord(this.tablePath, name);
  this.saved = await this.openTable();
});

When("she returns to {string} through {string} and {string}", async function (tableName: string, organizationName: string, databaseName: string) {
  await this.driver.restart();
  const database = await findDatabase(this, organizationName, databaseName);
  const tables = await this.driver.listTables(database);
  assert.deepEqual(tables, [{ id: this.tableId, name: tableName }]);
  this.reopened = await this.openTable();
});

Then("she sees exactly one record with the Name {string}", function (name: string) {
  const { reopened, saved } = this;
  assert.deepEqual(reopened, saved);
  const [field] = reopened.fields;
  assert.ok(field);
  assert.deepEqual(reopened.records, [{ id: this.recordId, values: { [field.id]: name } }]);
});

Given("Clara has added {string} to Wildflower’s {string} Table", async function (name: string, table: string) {
  await createTable(this, "Wildflower Ski Days", table);
  await this.setup.addRecord(this.tablePath, name);
});

When("Matt tries to open {string} from an unrelated Account", async function (table: string) {
  assert.equal(table, "Kids");
  await this.driver.useAccount("matt");
  this.denied = await this.driver.openTable(this.tablePath);
});

Then("he cannot see the Table or its records", async function () {
  const mattOrganizations = await this.driver.listOrganizations();
  assert.deepEqual(mattOrganizations, []);
  const missing = await this.driver.openTable({ ...this.tablePath, tableId: randomUUID() });
  assert.equal(this.denied.type, "Unavailable");
  assert.deepEqual(this.denied, missing);
});

Given("Clara administers a private Kids Table with two records named {string}", async function (name: string) {
  await createTable(this, "Wildflower Ski Days", "Kids");
  await this.setup.addRecord(this.tablePath, name);
  await this.setup.addRecord(this.tablePath, name);
  const table = await this.setup.openTable(this.tablePath);
  assert.equal(table.type, "OpenTable");
  this.saved = table;
});

When("Clara edits the second child's Name Cell to {string}", async function (value: string) {
  const [field] = this.saved.fields;
  const [, child] = this.saved.records;
  assert.ok(field && child);
  await this.driver.editCell(this.tablePath, child.id, field.id, value);
});

Then("on reopening Kids she sees {string} and {string} in that order", async function (first: string, second: string) {
  await this.driver.restart();
  this.reopened = await this.openTable();
  const [field] = this.reopened.fields;
  assert.ok(field);
  assert.deepEqual(this.reopened.records.map(({ values }) => values[field.id]), [first, second]);
});

Then("both records keep their original IDs", function () {
  assert.deepEqual(this.reopened.records.map(({ id }) => id), this.saved.records.map(({ id }) => id));
});

Then("Kids stays private", async function () {
  const status = await this.driver.publicationStatus(this.tablePath);
  assert.equal(status.phase, "Private");
  await this.driver.observePublicationStatus?.(status);
});
