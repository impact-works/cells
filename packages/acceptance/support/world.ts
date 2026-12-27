import assert from "node:assert/strict";
import * as cucumber from "@cucumber/cucumber";
import type {
  DatabasePath, NamedEntity, OrganizationPath, PublicationPreview, PublicationStatus,
  PublishView, PublishViewResult, TablePath, TableView,
} from "@cells/application";
import { publicRepoFixture, type PublicRepoFixture } from "@cells/publishing/testing";

export type TestAccount = "colleen" | "matt";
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

export class CellsWorld extends cucumber.World<{ driver?: "mcp" | "browser"; storage?: "file" | "atproto" }> {
  driver!: Driver;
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

  async openTable() {
    const table = await this.driver.openTable(this.tablePath);
    assert.equal(table.type, "OpenTable");
    return table;
  }

  get databasePath(): DatabasePath {
    return { organizationId: this.organizationId, databaseId: this.databaseId };
  }

  get tablePath(): TablePath {
    return { ...this.databasePath, tableId: this.tableId };
  }
}

export const Given = cucumber.Given<CellsWorld>;
export const When = cucumber.When<CellsWorld>;
export const Then = cucumber.Then<CellsWorld>;

cucumber.setWorldConstructor(CellsWorld);
cucumber.setDefaultTimeout(60_000);

cucumber.Before<CellsWorld>({ timeout: 75_000 }, async function ({ pickle }) {
  if (pickle.uri.endsWith("publish-view.feature")) this.publicRepo = await publicRepoFixture();
  if (this.parameters.driver === "browser") {
    const { openBrowser } = await import("./browser.js");
    this.driver = (await openBrowser(undefined, this.publicRepo)).driver;
  } else if (this.parameters.driver === "mcp") {
    const { mcpDriver } = await import("./mcp.js");
    this.driver = await mcpDriver(this.publicRepo);
  } else {
    const { directDriver } = await import("./direct.js");
    this.driver = await directDriver(this.parameters.storage, this.publicRepo);
  }
});

cucumber.After<CellsWorld>(async function () {
  try {
    await this.driver?.close();
  } finally {
    await this.publicRepo?.close();
  }
});
