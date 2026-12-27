import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Unavailable, type Command, type DatabasePath, type OrganizationPath, type Query, type ReadModel, type TablePath } from "@cells/application";
import { roomsPath, type PublicRepoFixture } from "@cells/publishing/testing";

export function unavailable(error: unknown) {
  if (error instanceof Unavailable) return { type: "Unavailable" } as const;
  throw error;
}

// The direct and MCP drivers submit the same commands and expect the same replies.
export function requests(
  execute: (command: Command) => Promise<unknown>,
  query: (query: Query) => Promise<Record<string, unknown>>,
  repo?: PublicRepoFixture,
) {
  async function submit(command: Command) {
    assert.deepEqual(await execute(command), { id: command.id });
    return command.id;
  }

  async function read<Q extends Query>(input: Q) {
    const result = await query(input);
    assert.equal(result.type, input.type);
    return result as Extract<ReadModel, { type: Q["type"] }>;
  }

  async function listTables(path: DatabasePath) {
    return (await read({ type: "ListTables", ...path })).tables;
  }

  return {
    createOrganization: (name: string) => submit({ type: "CreateOrganization", id: randomUUID(), name }),
    createDatabase: (path: OrganizationPath, name: string) =>
      submit({ type: "CreateDatabase", id: repo ? roomsPath.databaseId : randomUUID(), ...path, name }),
    async createTable(path: DatabasePath, name: string) {
      const first = repo && (await listTables(path)).length === 0;
      return submit({ type: "CreateTable", id: first ? roomsPath.tableId : randomUUID(), ...path, name });
    },
    addRecord: (path: TablePath, name: string) => submit({ type: "AddRecord", id: randomUUID(), ...path, name }),
    async editCell(path: TablePath, recordId: string, fieldId: string, value: string) {
      await submit({ type: "EditCell", id: randomUUID(), ...path, recordId, fieldId, value });
    },
    async listOrganizations() {
      return (await read({ type: "ListOrganizations" })).organizations;
    },
    async listDatabases(path: OrganizationPath) {
      return (await read({ type: "ListDatabases", ...path })).databases;
    },
    listTables,
    openTable: (path: TablePath) => read({ type: "OpenTable", ...path }).catch(unavailable),
    previewPublication: (path: TablePath) => read({ type: "PreviewPublication", ...path }).catch(unavailable),
    publicationStatus: (path: TablePath) => read({ type: "GetPublicationStatus", ...path }),
  };
}
