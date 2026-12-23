import { After, Before, World, setDefaultTimeout, setWorldConstructor } from "@cucumber/cucumber";
import type { PublicationPreview, PublicationStatus, PublishViewResult, DatabasePath, NamedEntity, OrganizationPath, TablePath, TableView } from "@cells/application";

import { publicRepoFixture, type PublicRepoFixture } from "./public-repo.js";

export type TestAccount = "colleen" | "matt";
export type TableResult = TableView | { type: "Unavailable" };

export interface PrivateTableDriver {
  useAccount(accountId: TestAccount): Promise<void>;
  createOrganization(name: string): Promise<string>;
  createDatabase(path: OrganizationPath, name: string): Promise<string>;
  createTable(path: DatabasePath, name: string): Promise<string>;
  addRecord(path: TablePath, name: string): Promise<string>;
  listOrganizations(): Promise<NamedEntity[]>;
  listDatabases(path: OrganizationPath): Promise<NamedEntity[]>;
  listTables(path: DatabasePath): Promise<NamedEntity[]>;
  openTable(path: TablePath): Promise<TableResult>;
  restart(): Promise<void>;
  close(): Promise<void>;
}

export class PrivateTableWorld extends World<{ driver?: "mcp" | "browser"; storage?: "file" | "atproto" }> {
  driver!: PrivateTableDriver;
  publicRepo?: PublicRepoFixture;
  preview!: PublicationPreview;
  publicationStatus!: PublicationStatus;
  reviewResult?: PublishViewResult | { type: "Unavailable" };
  deniedPreview!: PublicationPreview | { type: "Unavailable" };
  tenantsId?: string;
  publicRooms!: { id: string; name: string }[];
  yaml!: string[];
  organizationId!: string;
  databaseId!: string;
  tableId!: string;
  recordId!: string;
  saved!: TableView;
  reopened!: TableView;
  denied!: TableResult;

  get databasePath(): DatabasePath {
    return { organizationId: this.organizationId, databaseId: this.databaseId };
  }

  get tablePath(): TablePath {
    return { ...this.databasePath, tableId: this.tableId };
  }
}

setWorldConstructor(PrivateTableWorld);
setDefaultTimeout(60_000);

Before({ timeout: 75_000 }, async function (this: PrivateTableWorld, { pickle }) {
  if (pickle.uri.endsWith("publish-rooms.feature")) this.publicRepo = await publicRepoFixture();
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

After(async function (this: PrivateTableWorld) {
  try {
    await this.driver?.close();
  } finally {
    await this.publicRepo?.close();
  }
});
