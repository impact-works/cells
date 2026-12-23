import assert from "node:assert/strict";
import { setTimeout } from "node:timers/promises";
import { Given, Then, When } from "@cucumber/cucumber";
import type { PublicationPreview, PublicationStatus, PublishView, PublishViewResult, TablePath } from "@cells/application";
import { roomCollection, roomsPath, roomSchema, schemaCollection } from "./public-repo.js";
import type { PrivateTableDriver, PrivateTableWorld } from "./world.js";

export interface PublishingDriver extends PrivateTableDriver {
  previewPublication(path: TablePath): Promise<PublicationPreview | { type: "Unavailable" }>;
  publishView(command: PublishView): Promise<PublishViewResult | { type: "Unavailable" }>;
  publicationStatus(path: TablePath): Promise<PublicationStatus>;
  observePublicationStatus?(status: PublicationStatus): Promise<void>;
  cancelPublication(): Promise<void>;
  stop(): Promise<void>;
}

function fixture(world: PrivateTableWorld) {
  assert.ok(world.publicRepo);
  return world.publicRepo;
}

function driver(world: PrivateTableWorld): PublishingDriver {
  return world.driver as PublishingDriver;
}

async function summary(world: PrivateTableWorld) {
  const result = await driver(world).previewPublication(roomsPath);
  assert.equal(result.type, "PreviewPublication", "Matt can review the Rooms Default View");
  return result;
}

function command({ path, field, revision, destination }: PublicationPreview): PublishView {
  return { type: "PublishView", ...path, fieldId: field.id, revision, destination };
}

async function publish(world: PrivateTableWorld) {
  world.preview = await summary(world);
  assert.equal((await driver(world).publishView(command(world.preview))).type, "ViewMadePublic");
}

async function waitForStatus(world: PrivateTableWorld, phase: PublicationStatus["phase"], retrying?: boolean) {
  for (let count = 0; count < 100; ++count) {
    const status = await driver(world).publicationStatus(roomsPath);
    if (status.phase === phase && (retrying === undefined || status.retrying === retrying)) {
      await driver(world).observePublicationStatus?.(status);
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
    const name = lines[i + 1]?.match(/^  name: (".*")$/)?.[1];
    assert.ok(id && name);
    const key: unknown = JSON.parse(id);
    const value: unknown = JSON.parse(name);
    assert.ok(typeof key === "string" && typeof value === "string");
    rooms.push({ id: key, name: value });
  }
  assert.deepEqual(rooms.map(({ id }) => id), rooms.map(({ id }) => id).sort());
  assert.equal(new Set(rooms.map(({ id }) => id)).size, rooms.length);
  return rooms;
}

async function yamlRooms(world: PrivateTableWorld) {
  return parseRooms(await fixture(world).yaml());
}

async function checkRooms(world: PrivateTableWorld, names: string[]) {
  const rooms = await yamlRooms(world);
  assert.deepEqual(rooms.map(({ name }) => name).sort(), names.sort());
  return rooms;
}

async function tenants(world: PrivateTableWorld, name: string) {
  const tableId = world.tenantsId ??= await world.driver.createTable(world.databasePath, "Tenants");
  await world.driver.addRecord({ ...world.databasePath, tableId }, name);
}

async function published(world: PrivateTableWorld, names: string[]) {
  for (const name of names) await world.driver.addRecord(roomsPath, name);
  await publish(world);
  await waitForStatus(world, "Published");
  return checkRooms(world, names);
}

Given("Matt administers NCLT’s {string} Database", async function (this: PrivateTableWorld, database: string) {
  await this.driver.useAccount("matt");
  this.organizationId = roomsPath.organizationId;
  this.databaseId = await this.driver.createDatabase({ organizationId: this.organizationId }, database);
  assert.equal(this.databaseId, roomsPath.databaseId);
});

Given("it has an empty {string} Table with the Text Field {string}", async function (this: PrivateTableWorld, table: string, field: string) {
  this.tableId = await this.driver.createTable(this.databasePath, table);
  assert.equal(this.tableId, roomsPath.tableId);
  const opened = await this.driver.openTable(roomsPath);
  assert.equal(opened.type, "OpenTable");
  assert.equal(opened.table.name, table);
  assert.deepEqual(opened.fields.map(({ name, type }) => ({ name, type })), [{ name: field, type: "Text" }]);
  assert.deepEqual(opened.records, []);
});

Given("the Rooms are {string}, {string} and {string}", async function (this: PrivateTableWorld, first: string, second: string, third: string) {
  for (const name of [first, second, third]) await this.driver.addRecord(roomsPath, name);
});

Given("the Rooms Table contains {string}", async function (this: PrivateTableWorld, name: string) {
  await this.driver.addRecord(roomsPath, name);
});

Given("the Tenants Table contains {string}", async function (this: PrivateTableWorld, name: string) {
  await tenants(this, name);
});

When("Matt previews publication of the Rooms Default View", async function (this: PrivateTableWorld) {
  this.preview = await summary(this);
});

Then("the summary names Rooms, its {int} records and the Name Field", function (this: PrivateTableWorld, count: number) {
  assert.equal(this.preview.tableName, "Rooms");
  assert.equal(this.preview.recordCount, count);
  assert.equal(this.preview.field.name, "Name");
});

Then("it explains that anyone can copy the Names and future additions will be public", function (this: PrivateTableWorld) {
  assert.match(this.preview.message, /Anyone.*read and copy/);
  assert.match(this.preview.message, /Rooms you add later/);
});

When("Matt cancels", async function (this: PrivateTableWorld) {
  await driver(this).cancelPublication();
});

Then("the Rooms Default View stays private and no Rooms or Rooms Lexicon are public", async function (this: PrivateTableWorld) {
  await waitForStatus(this, "Private");
  const repo = fixture(this);
  assert.deepEqual((await (await repo.readEndpoint("com.atproto.repo.listRecords", { collection: roomCollection })).json()).records, []);
  assert.equal((await repo.readEndpoint("com.atproto.repo.getRecord", { collection: schemaCollection, rkey: roomCollection })).ok, false);
});

Given("Matt is reviewing a summary for {string} alone", async function (this: PrivateTableWorld, name: string) {
  await this.driver.addRecord(roomsPath, name);
  this.preview = await summary(this);
  assert.equal(this.preview.recordCount, 1);
});

Given("{string} has since been added to Rooms", async function (this: PrivateTableWorld, name: string) {
  await this.driver.addRecord(roomsPath, name);
});

When("Matt tries to publish the Rooms Default View using the original summary", async function (this: PrivateTableWorld) {
  this.reviewResult = await driver(this).publishView(command(this.preview));
});

Then("the Rooms Default View stays private", async function (this: PrivateTableWorld) {
  await waitForStatus(this, "Private");
});

Then("Matt must review a new summary for {int} Rooms before publishing", function (this: PrivateTableWorld, count: number) {
  assert.equal(this.reviewResult?.type, "ReviewRequired");
  assert.equal(this.reviewResult.preview.recordCount, count);
  assert.notEqual(this.reviewResult.preview.revision, this.preview.revision);
});

Given("Colleen administers only Wildflower", async function (this: PrivateTableWorld) {
  this.preview = await summary(this);
  await this.driver.useAccount("colleen");
  const id = await this.driver.createOrganization("Wildflower");
  assert.deepEqual(await this.driver.listOrganizations(), [{ id, name: "Wildflower" }]);
});

When("Colleen tries to publish NCLT’s Rooms Default View", async function (this: PrivateTableWorld) {
  this.deniedPreview = await driver(this).previewPublication(roomsPath);
  this.reviewResult = await driver(this).publishView(command(this.preview));
});

Then("she cannot see the summary or publish the View", async function (this: PrivateTableWorld) {
  assert.deepEqual(this.deniedPreview, { type: "Unavailable" });
  assert.deepEqual(this.reviewResult, { type: "Unavailable" });
  await this.driver.useAccount("matt");
});

When(/^Matt reviews the summary and publishes the (?:empty )?Rooms Default View$/, async function (this: PrivateTableWorld) {
  await publish(this);
});

Given("public writes are temporarily unavailable", function (this: PrivateTableWorld) {
  fixture(this).controls.blocked = true;
});

When("public writes recover", function (this: PrivateTableWorld) {
  fixture(this).controls.blocked = false;
});

Then("the Rooms Default View is made public", async function (this: PrivateTableWorld) {
  assert.notEqual((await driver(this).publicationStatus(roomsPath)).phase, "Private");
});

Then("Matt sees Rooms as Public and Publishing", async function (this: PrivateTableWorld) {
  await waitForStatus(this, "Publishing", true);
});

Then("no Publication has completed", async function (this: PrivateTableWorld) {
  assert.equal((await driver(this).publicationStatus(roomsPath)).completedRevision, null);
});

Then("Matt sees Rooms as Public and Published", async function (this: PrivateTableWorld) {
  await waitForStatus(this, "Published");
});

Then(/^Cells eventually records a completed Publication for (the three Rooms|all four Rooms|"Gallery")$/, async function (this: PrivateTableWorld, label: string) {
  const status = await waitForStatus(this, "Published");
  assert.equal(status.completedRevision, status.revision);
  const names = label === '"Gallery"' ? ["Gallery"] : ["Metal studio", "Wood studio", "Gallery"];
  if (label === "all four Rooms") names.push("Pottery studio");
  await checkRooms(this, names);
});

Then("anyone can read the Rooms Lexicon and exactly those three Room Names", async function (this: PrivateTableWorld) {
  const response = await fixture(this).readEndpoint("com.atproto.repo.getRecord", { collection: schemaCollection, rkey: roomCollection });
  assert.deepEqual((await response.json()).value, roomSchema);
  await checkRooms(this, ["Metal studio", "Wood studio", "Gallery"]);
});

async function checkPrivate(world: PrivateTableWorld) {
  const repo = fixture(world);
  const publicRepo = await repo.readEndpoint("com.atproto.repo.describeRepo");
  assert.deepEqual((await publicRepo.json()).collections, [schemaCollection, roomCollection]);
  const history = await repo.readEndpoint("com.atproto.space.listRecords", { collection: "dev.cells.event" });
  assert.equal(history.status, 401);
  assert.doesNotMatch(await history.text(), /Example Arts Society|RecordAdded|ViewMadePublic/);
}

Then("the Tenants and private history remain inaccessible to the public", async function (this: PrivateTableWorld) {
  await checkPrivate(this);
});

Then("anyone can eventually read the Rooms Lexicon with no Rooms", async function (this: PrivateTableWorld) {
  await waitForStatus(this, "Published");
  const response = await fixture(this).readEndpoint("com.atproto.repo.getRecord", { collection: schemaCollection, rkey: roomCollection });
  assert.deepEqual((await response.json()).value, roomSchema);
  await checkRooms(this, []);
});

Then("the website script produces an empty list", async function (this: PrivateTableWorld) {
  assert.equal(await fixture(this).yaml(), "[]\n");
});

When("he repeats the same request after losing the reply", async function (this: PrivateTableWorld) {
  assert.equal((await driver(this).publishView(command(this.preview))).type, "ViewMadePublic");
});

Then("the Rooms Default View has been made public only once", async function (this: PrivateTableWorld) {
  await waitForStatus(this, "Published");
  assert.equal((await driver(this).publicationStatus(roomsPath)).initialRevision, this.preview.revision);
  // The focused Publishing history test checks the actual event count.
});

Then("the public list eventually contains {string} exactly once", async function (this: PrivateTableWorld, name: string) {
  await waitForStatus(this, "Published");
  await checkRooms(this, [name]);
});

Given("the Rooms Default View is public", async function (this: PrivateTableWorld) {
  for (const name of ["Metal studio", "Wood studio", "Gallery"]) await this.driver.addRecord(roomsPath, name);
  await publish(this);
});

Given("the first Publication has completed for {string}, {string} and {string}", async function (this: PrivateTableWorld, first: string, second: string, third: string) {
  await waitForStatus(this, "Published");
  this.publicRooms = await checkRooms(this, [first, second, third]);
});

When("Matt adds the record {string} to Rooms", async function (this: PrivateTableWorld, name: string) {
  this.recordId = await this.driver.addRecord(roomsPath, name);
});

Then("the website script lists all four Rooms exactly once", async function (this: PrivateTableWorld) {
  await checkRooms(this, ["Metal studio", "Wood studio", "Gallery", "Pottery studio"]);
});

Then("the original three Rooms retain their IDs", async function (this: PrivateTableWorld) {
  const rooms = await yamlRooms(this);
  assert.deepEqual(rooms.filter(({ name }) => name !== "Pottery studio"), this.publicRooms);
});

Given("{string} is the only published Room", async function (this: PrivateTableWorld, name: string) {
  this.publicRooms = await published(this, [name]);
  this.publicationStatus = await driver(this).publicationStatus(roomsPath);
});

When("Matt adds the record {string} to Tenants", async function (this: PrivateTableWorld, name: string) {
  await tenants(this, name);
});

Then("Rooms remains Published with the same public records", async function (this: PrivateTableWorld) {
  await waitForStatus(this, "Published");
  assert.deepEqual(await yamlRooms(this), this.publicRooms);
});

Then("no further Publication has completed for Rooms", async function (this: PrivateTableWorld) {
  assert.deepEqual(await driver(this).publicationStatus(roomsPath), this.publicationStatus);
});

Then("the Tenant remains private", async function (this: PrivateTableWorld) {
  await checkPrivate(this);
});

Then("Matt sees the saved Room and the View marked Public with Update pending", async function (this: PrivateTableWorld) {
  const table = await this.driver.openTable(roomsPath);
  assert.equal(table.type, "OpenTable");
  const record = table.records.find(({ id }) => id === this.recordId);
  assert.deepEqual(Object.values(record?.values ?? {}), ["Pottery studio"]);
  await waitForStatus(this, "Update pending", true);
});

When("Cells restarts and public writes recover", async function (this: PrivateTableWorld) {
  await this.driver.restart();
  fixture(this).controls.blocked = false;
});

Then("the public list eventually contains {string} and {string} once each", async function (this: PrivateTableWorld, first: string, second: string) {
  await waitForStatus(this, "Published");
  await checkRooms(this, [first, second]);
});

Given("two different Rooms named {string} are published", async function (this: PrivateTableWorld, name: string) {
  this.publicRooms = await published(this, [name, name]);
});

When("the website script reads the public View twice while Cells is stopped", async function (this: PrivateTableWorld) {
  await driver(this).stop();
  this.yaml = [await fixture(this).yaml(), await fixture(this).yaml()];
});

Then("both YAML files are identical", function (this: PrivateTableWorld) {
  assert.equal(this.yaml[0], this.yaml[1]);
});

Then("each contains only two entries named {string} with different stable IDs", function (this: PrivateTableWorld, name: string) {
  assert.equal(this.yaml.length, 2);
  for (const yaml of this.yaml) {
    const rooms = parseRooms(yaml);
    assert.deepEqual(rooms.map((room) => room.name), [name, name]);
    assert.deepEqual(rooms, this.publicRooms);
  }
});
