import { After, Before, World, setDefaultTimeout, setWorldConstructor } from "@cucumber/cucumber";
import type { DatabasePath, NamedEntity, OrganizationPath, TablePath, TableView } from "@cells/application";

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

Before({ timeout: 75_000 }, async function (this: PrivateTableWorld) {
  if (this.parameters.driver === "browser") {
    const { openBrowser } = await import("./browser.js");
    this.driver = (await openBrowser()).driver;
  } else if (this.parameters.driver === "mcp") {
    const { mcpDriver } = await import("./mcp.js");
    this.driver = await mcpDriver();
  } else {
    const { directDriver } = await import("./direct.js");
    this.driver = await directDriver(this.parameters.storage);
  }
});

After(async function (this: PrivateTableWorld) {
  await this.driver?.close();
});
