import { approval } from "@cells/application/review";
import assert from "node:assert/strict";
import { setTimeout } from "node:timers/promises";
import type { PublicationStatus } from "@cells/application";
import { roomCollection, roomsPath, roomSchema, schemaCollection } from "./public-repo.js";
import { Given, Then, When, type CellsWorld } from "./world.js";

const firstThree = ["Metal studio", "Wood studio", "Gallery"];
const allFour = [...firstThree, "Pottery studio"];

async function summary(world: CellsWorld) {
  const result = await world.driver.previewPublication(roomsPath);
  assert.equal(result.type, "PreviewPublication", "Matt can review the Rooms Default View");
  return result;
}

async function publish(world: CellsWorld) {
  world.preview = await summary(world);
  assert.equal((await world.driver.publishView(approval(world.preview))).type, "ViewMadePublic");
}

async function waitForStatus(world: CellsWorld, phase: PublicationStatus["phase"], retrying?: boolean) {
  for (let count = 0; count < 100; ++count) {
    const status = await world.driver.publicationStatus(roomsPath);
    if (status.phase === phase && (retrying === undefined || status.retrying === retrying)) {
      await world.driver.observePublicationStatus?.(status);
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

async function checkRooms(world: CellsWorld, names: string[]) {
  const rooms = await yamlRooms(world);
  assert.deepEqual(rooms.map(({ name }) => name).sort(), names.toSorted());
  return rooms;
}

async function checkLexiconAndRooms(world: CellsWorld, names: string[]) {
  const response = await world.repo.readEndpoint("com.atproto.repo.getRecord", { collection: schemaCollection, rkey: roomCollection });
  assert.deepEqual((await response.json()).value, roomSchema);
  await checkRooms(world, names);
}

async function tenants(world: CellsWorld, name: string) {
  const tableId = world.tenantsId ??= await world.driver.createTable(world.databasePath, "Tenants");
  await world.driver.addRecord({ ...world.databasePath, tableId }, name);
}

async function published(world: CellsWorld, names: string[]) {
  for (const name of names) await world.driver.addRecord(roomsPath, name);
  await publish(world);
  await waitForStatus(world, "Published");
  return checkRooms(world, names);
}

Given("Matt administers NCLT’s {string} Database", async function (database: string) {
  await this.driver.useAccount("matt");
  this.organizationId = roomsPath.organizationId;
  this.databaseId = await this.driver.createDatabase({ organizationId: this.organizationId }, database);
  assert.equal(this.databaseId, roomsPath.databaseId);
});

Given("it has an empty {string} Table with the Text Field {string}", async function (table: string, field: string) {
  this.tableId = await this.driver.createTable(this.databasePath, table);
  assert.equal(this.tableId, roomsPath.tableId);
  const opened = await this.openTable();
  assert.equal(opened.table.name, table);
  assert.deepEqual(opened.fields.map(({ name, type }) => ({ name, type })), [{ name: field, type: "Text" }]);
  assert.deepEqual(opened.records, []);
});

Given("the Rooms are {string}, {string} and {string}", async function (first: string, second: string, third: string) {
  for (const name of [first, second, third]) await this.driver.addRecord(roomsPath, name);
});

Given("the Rooms Table contains {string}", async function (name: string) {
  await this.driver.addRecord(roomsPath, name);
});

Given("the Tenants Table contains {string}", async function (name: string) {
  await tenants(this, name);
});

When("Matt previews publication of the Rooms Default View", async function () {
  this.preview = await summary(this);
});

Then("the summary names Rooms, its {int} records and the Name Field", function (count: number) {
  assert.equal(this.preview.tableName, "Rooms");
  assert.equal(this.preview.recordCount, count);
  assert.equal(this.preview.field.name, "Name");
});

Then("it explains that anyone can copy the Names and future additions will be public", function () {
  assert.match(this.preview.message, /Anyone.*read and copy/);
  assert.match(this.preview.message, /Rooms you add later/);
});

When("Matt cancels", async function () {
  await this.driver.cancelPublication();
});

Then("the Rooms Default View stays private and no Rooms or Rooms Lexicon are public", async function () {
  await waitForStatus(this, "Private");
  const rooms = await this.repo.readEndpoint("com.atproto.repo.listRecords", { collection: roomCollection });
  const lexicon = await this.repo.readEndpoint("com.atproto.repo.getRecord", { collection: schemaCollection, rkey: roomCollection });
  assert.deepEqual((await rooms.json()).records, []);
  assert.equal(lexicon.ok, false);
});

Given("Matt is reviewing a summary for {string} alone", async function (name: string) {
  await this.driver.addRecord(roomsPath, name);
  this.preview = await summary(this);
  assert.equal(this.preview.recordCount, 1);
});

Given("{string} has since been added to Rooms", async function (name: string) {
  await this.driver.addRecord(roomsPath, name);
});

When("Matt tries to publish the Rooms Default View using the original summary", async function () {
  this.reviewResult = await this.driver.publishView(approval(this.preview));
});

Then("the Rooms Default View stays private", async function () {
  await waitForStatus(this, "Private");
});

Then("Matt must review a new summary for {int} Rooms before publishing", function (count: number) {
  assert.equal(this.reviewResult?.type, "ReviewRequired");
  assert.equal(this.reviewResult.preview.recordCount, count);
  assert.notEqual(this.reviewResult.preview.revision, this.preview.revision);
});

Given("Colleen administers only Wildflower", async function () {
  this.preview = await summary(this);
  await this.driver.useAccount("colleen");
  const id = await this.driver.createOrganization("Wildflower");
  assert.deepEqual(await this.driver.listOrganizations(), [{ id, name: "Wildflower" }]);
});

When("Colleen tries to publish NCLT’s Rooms Default View", async function () {
  this.deniedPreview = await this.driver.previewPublication(roomsPath);
  this.reviewResult = await this.driver.publishView(approval(this.preview));
});

Then("she cannot see the summary or publish the View", async function () {
  assert.deepEqual(this.deniedPreview, { type: "Unavailable" });
  assert.deepEqual(this.reviewResult, { type: "Unavailable" });
  await this.driver.useAccount("matt");
});

When(/^Matt reviews the summary and publishes the (?:empty )?Rooms Default View$/, async function () {
  await publish(this);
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
  await waitForStatus(this, "Publishing", true);
});

Then("no Publication has completed", async function () {
  assert.equal((await this.driver.publicationStatus(roomsPath)).completedRevision, null);
});

Then("Matt sees Rooms as Public and Published", async function () {
  await waitForStatus(this, "Published");
});

Then(/^Cells eventually records a completed Publication for (the three Rooms|all four Rooms|"Gallery")$/, async function (label: string) {
  const status = await waitForStatus(this, "Published");
  assert.equal(status.completedRevision, status.revision);
  const names = label === '"Gallery"' ? ["Gallery"] : label === "all four Rooms" ? allFour : firstThree;
  await checkRooms(this, names);
});

Then("anyone can read the Rooms Lexicon and exactly those three Room Names", async function () {
  await checkLexiconAndRooms(this, firstThree);
});

async function checkPrivate(world: CellsWorld) {
  const repo = world.repo;
  const publicRepo = await repo.readEndpoint("com.atproto.repo.describeRepo");
  assert.deepEqual((await publicRepo.json()).collections, [schemaCollection, roomCollection]);
  const history = await repo.readEndpoint("com.atproto.space.listRecords", { collection: "dev.cells.event" });
  assert.equal(history.status, 401);
  assert.doesNotMatch(await history.text(), /Example Arts Society|RecordAdded|ViewMadePublic/);
}

Then("the Tenants and private history remain inaccessible to the public", async function () {
  await checkPrivate(this);
});

Then("anyone can eventually read the Rooms Lexicon with no Rooms", async function () {
  await waitForStatus(this, "Published");
  await checkLexiconAndRooms(this, []);
});

Then("the website script produces an empty list", async function () {
  assert.equal(await this.repo.yaml(), "[]\n");
});

When("he repeats the same request after losing the reply", async function () {
  assert.equal((await this.driver.publishView(approval(this.preview))).type, "ViewMadePublic");
});

Then("the Rooms Default View has been made public only once", async function () {
  const status = await waitForStatus(this, "Published");
  assert.equal(status.initialRevision, this.preview.revision);
  // The focused Publishing history test checks the actual event count.
});

Then("the public list eventually contains {string} exactly once", async function (name: string) {
  await waitForStatus(this, "Published");
  await checkRooms(this, [name]);
});

Given("the Rooms Default View is public", async function () {
  for (const name of firstThree) await this.driver.addRecord(roomsPath, name);
  await publish(this);
});

Given("the first Publication has completed for {string}, {string} and {string}", async function (first: string, second: string, third: string) {
  await waitForStatus(this, "Published");
  this.publicRooms = await checkRooms(this, [first, second, third]);
});

When("Matt adds the record {string} to Rooms", async function (name: string) {
  this.recordId = await this.driver.addRecord(roomsPath, name);
});

Then("the website script lists all four Rooms exactly once", async function () {
  await checkRooms(this, allFour);
});

Then("the original three Rooms retain their IDs", async function () {
  const rooms = await yamlRooms(this);
  assert.deepEqual(rooms.filter(({ name }) => name !== "Pottery studio"), this.publicRooms);
});

Given("{string} is the only published Room", async function (name: string) {
  this.publicRooms = await published(this, [name]);
  this.publicationStatus = await this.driver.publicationStatus(roomsPath);
});

When("Matt adds the record {string} to Tenants", async function (name: string) {
  await tenants(this, name);
});

Then("Rooms remains Published with the same public records", async function () {
  await waitForStatus(this, "Published");
  assert.deepEqual(await yamlRooms(this), this.publicRooms);
});

Then("no further Publication has completed for Rooms", async function () {
  assert.deepEqual(await this.driver.publicationStatus(roomsPath), this.publicationStatus);
});

Then("the Tenant remains private", async function () {
  await checkPrivate(this);
});

Then("Matt sees the saved Room and the View marked Public with Update pending", async function () {
  const table = await this.openTable();
  const record = table.records.find(({ id }) => id === this.recordId);
  assert.deepEqual(Object.values(record?.values ?? {}), ["Pottery studio"]);
  await waitForStatus(this, "Update pending", true);
});

When("Cells restarts and public writes recover", async function () {
  await this.driver.restart();
  this.repo.controls.blocked = false;
});

Then("the public list eventually contains {string} and {string} once each", async function (first: string, second: string) {
  await waitForStatus(this, "Published");
  await checkRooms(this, [first, second]);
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
  const { record, fieldId } = await soleRoom(world);
  await world.driver.editCell(roomsPath, record.id, fieldId, value);
}

When("Matt clears its Name Cell", async function () {
  await editName(this, "");
});

Then("Rooms still contains one record with a blank Name", async function () {
  const { record, fieldId } = await soleRoom(this);
  assert.equal(record.values[fieldId], "");
});

async function checkCorrectedRoom(world: CellsWorld, name: string) {
  await waitForStatus(world, "Published");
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
  const status = await waitForStatus(this, "Update pending", true);
  assert.equal(status.completedRevision, this.publicationStatus.completedRevision);
  assert.deepEqual(await yamlRooms(this), this.publicRooms);
});

Then("the website script eventually lists only {string} under the original public ID", async function (name: string) {
  await checkCorrectedRoom(this, name);
});
