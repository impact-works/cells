import { approval } from "@cells/application/review";
import assert from "node:assert/strict";
import { setTimeout } from "node:timers/promises";
import type { PublicationStatus } from "@cells/application";
import { roomCollection, roomsPath, roomSchema, schemaCollection } from "@cells/publishing/testing";
import { Given, Then, When, type CellsWorld, type Driver, type SetupWorld } from "./world.js";

const firstThree = ["Metal studio", "Wood studio", "Gallery"];
const allFour = [...firstThree, "Pottery studio"];

async function summary(driver: Driver) {
  const result = await driver.previewPublication(roomsPath);
  assert.equal(result.type, "PreviewPublication", "Matt can review the Rooms Default View");
  return result;
}

async function publish(driver: Driver) {
  const preview = await summary(driver);
  assert.equal((await driver.publishView(approval(preview))).type, "ViewMadePublic");
  return preview;
}

async function waitForStatus(driver: Driver, phase: PublicationStatus["phase"], retrying?: boolean) {
  for (let count = 0; count < 100; ++count) {
    const status = await driver.publicationStatus(roomsPath);
    if (status.phase === phase && (retrying === undefined || status.retrying === retrying)) {
      await driver.observePublicationStatus?.(status);
      return status;
    }
    await setTimeout(60);
  }
  assert.fail(`Rooms did not reach ${phase}`);
}

function parseRooms(yaml: string) {
  if (yaml === "[]\n") return [];
  const lines = yaml.trimEnd().split("\n");
  assert.equal(lines.length % 2, 0);
  const rooms: { id: string; name: string }[] = [];
  for (let i = 0; i < lines.length; i += 2) {
    const id = lines[i]?.match(/^- id: (".*")$/)?.[1];
    const name = lines[i + 1]?.match(/^ {2}name: (".*")$/)?.[1];
    assert.ok(id && name);
    const key: unknown = JSON.parse(id);
    const value: unknown = JSON.parse(name);
    assert.ok(typeof key === "string" && typeof value === "string");
    rooms.push({ id: key, name: value });
  }
  const ids = rooms.map(({ id }) => id);
  assert.deepEqual(ids, [...new Set(ids)].sort());
  return rooms;
}

async function yamlRooms(world: CellsWorld) {
  return parseRooms(await world.repo.yaml());
}

function checkRooms(yaml: string, names: string[]) {
  const rooms = parseRooms(yaml);
  assert.deepEqual(rooms.map(({ name }) => name).sort(), names.toSorted());
  return rooms;
}

async function checkLexicon(world: CellsWorld) {
  const response = await world.repo.readEndpoint("com.atproto.repo.getRecord", { collection: schemaCollection, rkey: roomCollection });
  assert.deepEqual((await response.json()).value, roomSchema);
}

async function published(world: SetupWorld, names: string[]) {
  for (const name of names) await world.setup.addRecord(roomsPath, name);
  await publish(world.setup);
  world.publicationStatus = await waitForStatus(world.setup, "Published");
  return checkRooms(await world.repo.yaml(), names);
}

Given("Matt administers NCLT’s {string} Database", async function (database: string) {
  this.organizationId = roomsPath.organizationId;
  this.databaseId = await this.setup.createDatabase({ organizationId: this.organizationId }, database);
  assert.equal(this.databaseId, roomsPath.databaseId);
});

Given("it has an empty {string} Table with the Text Field {string}", async function (table: string, field: string) {
  this.tableId = await this.setup.createTable(this.databasePath, table);
  assert.equal(this.tableId, roomsPath.tableId);
  const opened = await this.setup.openTable(roomsPath);
  assert.equal(opened.type, "OpenTable");
  assert.equal(opened.table.name, table);
  assert.deepEqual(opened.fields.map(({ name, type }) => ({ name, type })), [{ name: field, type: "Text" }]);
  assert.deepEqual(opened.records, []);
});

Given("the Rooms are {string}, {string} and {string}", async function (first: string, second: string, third: string) {
  for (const name of [first, second, third]) await this.setup.addRecord(roomsPath, name);
});

Given("the Rooms Table contains {string}", async function (name: string) {
  await this.setup.addRecord(roomsPath, name);
});

Given("the Tenants Table is empty", async function () {
  this.tenantsId = await this.setup.createTable(this.databasePath, "Tenants");
});

Given("the Tenants Table contains {string}", async function (name: string) {
  const tableId = await this.setup.createTable(this.databasePath, "Tenants");
  await this.setup.addRecord({ ...this.databasePath, tableId }, name);
});

When("Matt previews publication of the Rooms Default View", async function () {
  this.preview = await summary(this.driver);
});

Then("the summary shows {int} records in Rooms and the Name Field", function (count: number) {
  assert.equal(this.preview.tableName, "Rooms");
  assert.equal(this.preview.recordCount, count);
  assert.equal(this.preview.field.name, "Name");
});

Then("it explains that anyone can copy the Names and future additions will be public", function () {
  assert.match(this.preview.message, /Rooms · Published by NCLT/);
  assert.match(this.preview.message, /Anyone.*read and copy/);
  assert.match(this.preview.message, /records you add later/);
});

When("Matt decides not to publish it", async function () {
  await this.driver.cancelPublication();
});

Then("the Rooms Default View stays private and no Rooms or Rooms Lexicon are public", async function () {
  await waitForStatus(this.driver, "Private");
  const rooms = await this.repo.readEndpoint("com.atproto.repo.listRecords", { collection: roomCollection });
  const lexicon = await this.repo.readEndpoint("com.atproto.repo.getRecord", { collection: schemaCollection, rkey: roomCollection });
  assert.deepEqual((await rooms.json()).records, []);
  assert.equal(lexicon.ok, false);
});

When("a record for {string} is created in Rooms before he confirms", async function (name: string) {
  assert.equal(this.preview.recordCount, 1);
  await this.addRoomDuringReview(name);
});

When("Matt tries to publish the Rooms Default View using the original summary", async function () {
  this.reviewResult = await this.driver.publishView(approval(this.preview));
});

Then("the Rooms Default View stays private", async function () {
  await waitForStatus(this.driver, "Private");
});

Then("Matt gets a new summary covering {int} Rooms before he can publish", function (count: number) {
  assert.equal(this.reviewResult?.type, "ReviewRequired");
  assert.equal(this.reviewResult.preview.recordCount, count);
  assert.notEqual(this.reviewResult.preview.revision, this.preview.revision);
});

Given("Clara administers only Wildflower", async function () {
  this.preview = await summary(this.setup);
  await this.setup.useAccount("clara");
  const id = await this.setup.createOrganization("Wildflower");
  assert.deepEqual(await this.setup.listOrganizations(), [{ id, name: "Wildflower" }]);
});

When("Clara tries to publish NCLT’s Rooms Default View", async function () {
  await this.driver.useAccount("clara");
  this.deniedPreview = await this.driver.previewPublication(roomsPath);
  this.reviewResult = await this.driver.publishView(approval(this.preview));
});

Then("she cannot preview or publish the View", async function () {
  assert.deepEqual(this.deniedPreview, { type: "Unavailable" });
  assert.deepEqual(this.reviewResult, { type: "Unavailable" });
  await this.driver.useAccount("matt");
});

When(/^Matt reviews the summary and publishes the (?:empty )?Rooms Default View$/, async function () {
  this.preview = await publish(this.driver);
});

Given("public writes are temporarily unavailable", function () {
  this.repo.controls.blocked = true;
});

When("public writes recover", function () {
  this.repo.controls.blocked = false;
});

Then("the Rooms Default View is made public", async function () {
  assert.notEqual((await this.driver.publicationStatus(roomsPath)).phase, "Private");
});

Then("Matt sees Rooms as Public and Publishing", async function () {
  await waitForStatus(this.driver, "Publishing", true);
});

Then("no Publication has completed", async function () {
  assert.equal((await this.driver.publicationStatus(roomsPath)).completedRevision, null);
});

Then("Matt sees Rooms as Public and Published", async function () {
  await waitForStatus(this.driver, "Published");
});

Then(/^Cells eventually records a completed Publication for (the three Rooms|all four Rooms|"Gallery")$/, async function (label: string) {
  const status = await waitForStatus(this.driver, "Published");
  assert.equal(status.completedRevision, status.revision);
  const names = label === '"Gallery"' ? ["Gallery"] : label === "all four Rooms" ? allFour : firstThree;
  this.publicationYaml = await this.repo.yaml();
  checkRooms(this.publicationYaml, names);
});

Then("anyone can read the Rooms Lexicon and exactly those three Room Names", async function () {
  await checkLexicon(this);
  checkRooms(this.publicationYaml, firstThree);
});

async function checkPublicCollections(world: CellsWorld) {
  const publicRepo = await world.repo.readEndpoint("com.atproto.repo.describeRepo");
  assert.deepEqual((await publicRepo.json()).collections, [schemaCollection, roomCollection, "social.cells.view"]);
}

Then("the Tenants and private history remain inaccessible to the public", async function () {
  await checkPublicCollections(this);
});

Then("anyone can eventually read the Rooms Lexicon with no Rooms", async function () {
  await waitForStatus(this.driver, "Published");
  await checkLexicon(this);
  this.publicationYaml = await this.repo.yaml();
  checkRooms(this.publicationYaml, []);
});

Then("the website script produces an empty list", function () {
  assert.equal(this.publicationYaml, "[]\n");
});

When("he repeats the same request after losing the reply", async function () {
  assert.equal((await this.driver.publishView(approval(this.preview))).type, "ViewMadePublic");
});

Then("the Rooms Default View has been made public only once", async function () {
  const status = await waitForStatus(this.driver, "Published");
  assert.equal(status.initialRevision, this.preview.revision);
  // The focused Publishing history test checks the actual event count.
});

Then("the public list eventually contains {string} exactly once", async function (name: string) {
  await waitForStatus(this.driver, "Published");
  checkRooms(await this.repo.yaml(), [name]);
});

Given("the Rooms Default View is public", async function () {
  for (const name of firstThree) await this.setup.addRecord(roomsPath, name);
  this.preview = await publish(this.setup);
});

Given("the first Publication has completed for {string}, {string} and {string}", async function (first: string, second: string, third: string) {
  await waitForStatus(this.setup, "Published");
  this.publicRooms = checkRooms(await this.repo.yaml(), [first, second, third]);
});

When("Matt adds the record {string} to Rooms", async function (name: string) {
  this.recordId = await this.driver.addRecord(roomsPath, name);
});

Then("the website script lists all four Rooms exactly once", function () {
  checkRooms(this.publicationYaml, allFour);
});

Then("the original three Rooms retain their IDs", function () {
  const rooms = parseRooms(this.publicationYaml);
  assert.deepEqual(rooms.filter(({ name }) => name !== "Pottery studio"), this.publicRooms);
});

Given("{string} is the only published Room", async function (name: string) {
  this.publicRooms = await published(this, [name]);
  const table = await this.setup.openTable(roomsPath);
  assert.equal(table.type, "OpenTable");
  assert.equal(table.records.length, 1);
  this.saved = table;
});

When("Matt adds the record {string} to Tenants", async function (name: string) {
  assert.ok(this.tenantsId);
  await this.driver.addRecord({ ...this.databasePath, tableId: this.tenantsId }, name);
});

Then("Rooms remains Published with the same public records", async function () {
  await waitForStatus(this.driver, "Published");
  assert.deepEqual(await yamlRooms(this), this.publicRooms);
});

Then("no further Publication has completed for Rooms", async function () {
  assert.deepEqual(await this.driver.publicationStatus(roomsPath), this.publicationStatus);
});

Then("the Tenant remains private", async function () {
  await checkPublicCollections(this);
});

Then("Matt sees the saved Room and the View marked Public with Update pending", async function () {
  const table = await this.openTable();
  const record = table.records.find(({ id }) => id === this.recordId);
  assert.deepEqual(Object.values(record?.values ?? {}), ["Pottery studio"]);
  await waitForStatus(this.driver, "Update pending", true);
});

When("Cells restarts and public writes recover", async function () {
  await this.driver.restart();
  this.repo.controls.blocked = false;
});

Then("the public list eventually contains {string} and {string} once each", async function (first: string, second: string) {
  await waitForStatus(this.driver, "Published");
  checkRooms(await this.repo.yaml(), [first, second]);
});

Given("two different Rooms named {string} are published", async function (name: string) {
  this.publicRooms = await published(this, [name, name]);
});

When("the website script reads the public View twice while Cells is stopped", async function () {
  await this.driver.stop();
  this.yaml = [await this.repo.yaml(), await this.repo.yaml()];
});

Then("both YAML files are identical", function () {
  assert.equal(this.yaml[0], this.yaml[1]);
});

Then("each contains only two entries named {string} with different stable IDs", function (name: string) {
  assert.equal(this.yaml.length, 2);
  for (const yaml of this.yaml) {
    const rooms = parseRooms(yaml);
    assert.deepEqual(rooms.map((room) => room.name), [name, name]);
    assert.deepEqual(rooms, this.publicRooms);
  }
});

async function soleRoom(world: CellsWorld) {
  const table = await world.openTable();
  assert.equal(table.records.length, 1);
  return { record: table.records[0]!, fieldId: table.fields[0]!.id };
}

async function editName(world: CellsWorld, value: string) {
  await world.driver.editCell(roomsPath, world.saved.records[0]!.id, world.saved.fields[0]!.id, value);
}

When("Matt clears its Name Cell", async function () {
  await editName(this, "");
});

Then("Rooms still contains one record with a blank Name", async function () {
  const { record, fieldId } = await soleRoom(this);
  assert.equal(record.values[fieldId], "");
});

async function checkCorrectedRoom(world: CellsWorld, name: string) {
  await waitForStatus(world.driver, "Published");
  assert.deepEqual(await yamlRooms(world), [{ id: world.publicRooms[0]!.id, name }]);
}

Then("the website script eventually lists the same public ID once with an empty Name", async function () {
  await checkCorrectedRoom(this, "");
});

When("Matt edits its Name Cell to {string} and then to {string}", async function (first: string, second: string) {
  await editName(this, first);
  await editName(this, second);
});

Then("Matt sees {string} and Public with Update pending", async function (name: string) {
  const { record, fieldId } = await soleRoom(this);
  assert.equal(record.values[fieldId], name);
  const status = await waitForStatus(this.driver, "Update pending", true);
  assert.equal(status.completedRevision, this.publicationStatus.completedRevision);
  assert.deepEqual(await yamlRooms(this), this.publicRooms);
});

Then("the website script eventually lists only {string} under the original public ID", async function (name: string) {
  await checkCorrectedRoom(this, name);
});
