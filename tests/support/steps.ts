import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Given, Then, When } from "@cucumber/cucumber";
import type { PrivateTableWorld } from "./world.js";

async function createDatabase(world: PrivateTableWorld, name: string) {
  world.organizationId = await world.driver.createOrganization("Wildflower");
  world.databaseId = await world.driver.createDatabase({ organizationId: world.organizationId }, name);
}

async function createTable(world: PrivateTableWorld, databaseName: string, tableName: string) {
  await createDatabase(world, databaseName);
  world.tableId = await world.driver.createTable(world.databasePath, tableName);
}

async function findDatabase(world: PrivateTableWorld, organizationName: string, databaseName: string) {
  const organizations = await world.driver.listOrganizations();
  assert.deepEqual(organizations, [{ id: world.organizationId, name: organizationName }]);
  const [organization] = organizations;
  assert.ok(organization);
  const databases = await world.driver.listDatabases({ organizationId: organization.id });
  assert.deepEqual(databases, [{ id: world.databaseId, name: databaseName }]);
  const [database] = databases;
  assert.ok(database);
  return { organizationId: organization.id, databaseId: database.id };
}

Given("Colleen has an Account with no Organizations", async function (this: PrivateTableWorld) {
  assert.deepEqual(await this.driver.listOrganizations(), []);
});

When("Colleen creates the Organization {string}", async function (this: PrivateTableWorld, name: string) {
  this.organizationId = await this.driver.createOrganization(name);
});

When("she creates the Database {string} in {string}", async function (this: PrivateTableWorld, name: string, organization: string) {
  assert.equal(organization, "Wildflower");
  this.databaseId = await this.driver.createDatabase({ organizationId: this.organizationId }, name);
});

Then("she can open {string} from {string}", async function (this: PrivateTableWorld, name: string, organization: string) {
  const path = await findDatabase(this, organization, name);
  assert.deepEqual(await this.driver.listTables(path), []);
});

Given("Colleen administers Wildflower’s {string} Database", async function (this: PrivateTableWorld, name: string) {
  await createDatabase(this, name);
});

When("she creates the Table {string}", async function (this: PrivateTableWorld, name: string) {
  this.tableId = await this.driver.createTable(this.databasePath, name);
});

Then("{string} is empty and has a single Text Field called {string}", async function (this: PrivateTableWorld, name: string, fieldName: string) {
  const tables = await this.driver.listTables(this.databasePath);
  assert.deepEqual(tables, [{ id: this.tableId, name }]);
  const empty = await this.driver.openTable(this.tablePath);
  assert.equal(empty.type, "OpenTable");
  const [field] = empty.fields;
  assert.ok(field?.id);
  assert.deepEqual(empty.fields, [{ id: field.id, name: fieldName, type: "Text" }]);
  assert.deepEqual(empty.records, []);
});

Given("Colleen has an empty {string} Table in Wildflower’s {string} Database", async function (this: PrivateTableWorld, table: string, database: string) {
  await createTable(this, database, table);
});

When("she adds a Kid named {string}", async function (this: PrivateTableWorld, name: string) {
  this.recordId = await this.driver.addRecord(this.tablePath, name);
  const saved = await this.driver.openTable(this.tablePath);
  assert.equal(saved.type, "OpenTable");
  this.saved = saved;
});

When("she returns to {string} through {string} and {string}", async function (this: PrivateTableWorld, tableName: string, organizationName: string, databaseName: string) {
  await this.driver.restart();
  const database = await findDatabase(this, organizationName, databaseName);
  const tables = await this.driver.listTables(database);
  assert.deepEqual(tables, [{ id: this.tableId, name: tableName }]);
  const [table] = tables;
  assert.ok(table);
  const reopened = await this.driver.openTable({ ...database, tableId: table.id });
  assert.equal(reopened.type, "OpenTable");
  this.reopened = reopened;
});

Then("she sees exactly one record with the Name {string}", function (this: PrivateTableWorld, name: string) {
  const { reopened, saved } = this;
  assert.deepEqual(reopened, saved);
  const [field] = reopened.fields;
  assert.ok(field);
  const fieldId = field.id;
  assert.deepEqual(reopened.records.map((record) => record.values[fieldId]), [name]);
  assert.deepEqual(reopened.records, [{ id: this.recordId, values: { [fieldId]: name } }]);
});

Given("Colleen has added {string} to Wildflower’s {string} Table", async function (this: PrivateTableWorld, name: string, table: string) {
  await createTable(this, "Wildflower Ski Days", table);
  await this.driver.addRecord(this.tablePath, name);
});

When("Matt tries to open {string} from an unrelated Account", async function (this: PrivateTableWorld, table: string) {
  assert.equal(table, "Kids");
  await this.driver.useAccount("matt");
  this.denied = await this.driver.openTable(this.tablePath);
});

Then("he cannot see the Table or its records", async function (this: PrivateTableWorld) {
  const mattOrganizations = await this.driver.listOrganizations();
  assert.deepEqual(mattOrganizations, []);
  const missing = await this.driver.openTable({ ...this.tablePath, tableId: randomUUID() });
  assert.equal(this.denied.type, "Unavailable");
  assert.deepEqual(this.denied, missing);
});
