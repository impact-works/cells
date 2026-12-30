import { organizationFixture } from "./organization-fixture.js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import * as cucumber from "@cucumber/cucumber";
import type {
  DatabasePath, NamedEntity, OrganizationPath, PublicationPreview, PublicationStatus,
  PublishView, PublishViewResult, TablePath, TableView,
} from "@cells/application";
import { openCells } from "@cells/host";
import { organization, publicRepoFixture, roomsPath, type PublicRepoFixture } from "@cells/publishing/testing";
import { directDriver } from "./direct.js";
import { joinFixture, type JoinDriver } from "./join.js";

export type TestAccount = "clara" | "matt";
type Denied = { type: "Unavailable" };
export type TableResult = TableView | Denied;

export interface Driver {
  useAccount(accountId: TestAccount): Promise<void>;
  createOrganization(name: string): Promise<string>;
  createDatabase(path: OrganizationPath, name: string): Promise<string>;
  createTable(path: DatabasePath, name: string): Promise<string>;
  addRecord(path: TablePath, name: string): Promise<string>;
  editCell(path: TablePath, recordId: string, fieldId: string, value: string): Promise<void>;
  listOrganizations(): Promise<NamedEntity[]>;
  listDatabases(path: OrganizationPath): Promise<NamedEntity[]>;
  listTables(path: DatabasePath): Promise<NamedEntity[]>;
  openTable(path: TablePath): Promise<TableResult>;
  previewPublication(path: TablePath): Promise<PublicationPreview | Denied>;
  publishView(command: PublishView): Promise<PublishViewResult | Denied>;
  publicationStatus(path: TablePath): Promise<PublicationStatus>;
  observePublicationStatus?(status: PublicationStatus): Promise<void>;
  cancelPublication(): Promise<void>;
  stop(): Promise<void>;
  restart(): Promise<void>;
  close(): Promise<void>;
}

export class SetupWorld extends cucumber.World<{ driver?: "mcp" | "browser"; storage?: "file" | "atproto" }> {
  setup!: Awaited<ReturnType<typeof directDriver>>;
  publicRepo?: PublicRepoFixture;
  preview!: PublicationPreview;
  publicationStatus!: PublicationStatus;
  reviewResult?: PublishViewResult | Denied;
  deniedPreview!: PublicationPreview | Denied;
  tenantsId?: string;
  publicRooms!: NamedEntity[];
  publicationYaml!: string;
  yaml!: string[];
  organizationId!: string;
  databaseId!: string;
  tableId!: string;
  recordId!: string;
  saved!: TableView;
  reopened!: TableView;
  denied!: TableResult;

  get repo() {
    assert.ok(this.publicRepo);
    return this.publicRepo;
  }

  get databasePath(): DatabasePath {
    return { organizationId: this.organizationId, databaseId: this.databaseId };
  }

  get tablePath(): TablePath {
    return { ...this.databasePath, tableId: this.tableId };
  }
}

class Scenario extends SetupWorld {
  driver!: Driver;

  async addRoomDuringReview(name: string) {
    if (this.driver === this.setup) {
      await this.setup.addRecord(roomsPath, name);
      return;
    }
    // Keep the real prompt pending. This concurrent writer needs no publication consumer.
    const cells = await openCells({
      file: this.setup.file, accountId: organization.accountId, preconfiguredOrganization: organization,
    });
    try {
      await cells.execute({ type: "AddRecord", id: randomUUID(), ...roomsPath, name });
    } finally {
      await cells.close();
    }
  }

  async openTable() {
    const table = await this.driver.openTable(this.tablePath);
    assert.equal(table.type, "OpenTable");
    return table;
  }
}

export type CellsWorld = Omit<Scenario, "setup">;
export const Given = cucumber.Given<SetupWorld>;
export const When = cucumber.When<CellsWorld>;
export const Then = cucumber.Then<CellsWorld>;

type JoinFixture = Awaited<ReturnType<typeof joinFixture>>;
type JoinScenario = {
  parameters: SetupWorld["parameters"];
  join: JoinFixture;
  setup: JoinFixture["setup"];
  driver?: JoinDriver;
  inbox: JoinFixture["inbox"];
  originalAccount: string;
};
export const JoinGiven = cucumber.Given<Pick<JoinScenario, "setup" | "originalAccount">>;
export const JoinWhen = cucumber.When<{ driver: JoinDriver }>;
export const JoinThen = cucumber.Then<Pick<JoinScenario, "inbox" | "originalAccount"> & { driver: JoinDriver }>;

type OrganizationFixture = Awaited<ReturnType<typeof organizationFixture>>;
type OrganizationScenario = {
  parameters: SetupWorld["parameters"];
  organizations: OrganizationFixture;
  setup: OrganizationFixture["setup"];
  driver: Awaited<ReturnType<OrganizationFixture["start"]>>;
  created: Awaited<ReturnType<OrganizationFixture["setup"]["create"]>>;
  discovered: Awaited<ReturnType<OrganizationScenario["driver"]["readIndependently"]>>;
  organizationId: string;
};
export const OrganizationGiven = cucumber.Given<Pick<OrganizationScenario, "setup" | "created">>;
export const OrganizationWhen = cucumber.When<Omit<OrganizationScenario, "setup">>;
export const OrganizationThen = cucumber.Then<Omit<OrganizationScenario, "setup">>;

cucumber.setWorldConstructor(Scenario);
cucumber.setDefaultTimeout(60_000);

cucumber.Before<Scenario | JoinScenario | OrganizationScenario>({ timeout: 75_000 }, async function ({ pickle }) {
  if (pickle.uri.endsWith("create-organization.feature")) {
    const world = this as OrganizationScenario;
    world.organizations = await organizationFixture(world.parameters.driver);
    world.setup = world.organizations.setup;
    return;
  }
  if ("organizations" in this) return;
  if (pickle.uri.endsWith("join-cells.feature")) {
    const world = this as JoinScenario;
    world.join = await joinFixture(Boolean(world.parameters.driver) || world.parameters.storage === "file", world.parameters.driver);
    world.setup = world.join.setup;
    world.inbox = world.join.inbox;
    return;
  }
  if ("join" in this) return;
  if (pickle.uri.endsWith("publish-view.feature")) this.publicRepo = await publicRepoFixture();
  this.setup = await directDriver(this.parameters.driver ? "file" : this.parameters.storage, this.publicRepo);
});

// Cucumber resolves And/But to the preceding step type, including in a Background.
cucumber.BeforeStep<Scenario | JoinScenario | OrganizationScenario>(async function ({ pickleStep }) {
  if (pickleStep.type === "Context" || this.driver) return;
  if ("organizations" in this) {
    this.driver = await this.organizations.start();
    return;
  }
  if ("join" in this) {
    this.driver = await this.join.start();
    return;
  }
  if (!this.parameters.driver) {
    this.driver = this.setup;
    return;
  }

  // Hand the same store to the interface without running two publication consumers.
  await this.setup.stop();
  const { file } = this.setup;
  assert.ok(file);
  if (this.parameters.driver === "browser") {
    const { openBrowser } = await import("./browser.js");
    this.driver = (await openBrowser(undefined, this.publicRepo, file)).driver;
  } else {
    const { mcpDriver } = await import("./mcp.js");
    this.driver = await mcpDriver(file, this.publicRepo);
  }
});

// Cucumber runs After hooks in reverse order, even when a previous hook fails.
cucumber.After<Scenario | JoinScenario | OrganizationScenario>(async function () {
  if (!("organizations" in this) && !("join" in this)) await this.publicRepo?.close();
});

cucumber.After<Scenario | JoinScenario | OrganizationScenario>(async function () {
  if ("organizations" in this) await this.organizations.close();
  else if ("join" in this) await this.join.close();
  else await this.setup?.close();
});

cucumber.After<Scenario | JoinScenario | OrganizationScenario>(async function () {
  if (!("organizations" in this) && !("join" in this) && this.driver !== this.setup) await this.driver?.close();
});
