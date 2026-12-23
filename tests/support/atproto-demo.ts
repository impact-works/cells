import assert from "node:assert/strict";
import { databaseStream, organizationStream, type Cells, type Query, type ReadModel } from "@cells/application";
import { openCells } from "@cells/local";
import { openAtprotoEventStore, type AtprotoEventStoreOptions } from "emmett-atproto";
import { atprotoConfigFromEnv } from "../../packages/local/src/atproto.js";

export async function observeWildflower(cells: Cells, config: AtprotoEventStoreOptions) {
  async function read<Q extends Query>(query: Q) {
    const result = await cells.query(query);
    assert.equal(result.type, query.type);
    return result as Extract<ReadModel, { type: Q["type"] }>;
  }
  const { organizations } = await read({ type: "ListOrganizations" });
  const [organization] = organizations;
  assert.deepEqual(organizations.map(({ name }) => name), ["Wildflower"]);
  const organizationId = organization!.id;
  const { databases } = await read({ type: "ListDatabases", organizationId });
  const [database] = databases;
  assert.deepEqual(databases.map(({ name }) => name), ["Wildflower Ski Days"]);
  const { tables } = await read({ type: "ListTables", organizationId, databaseId: database!.id });
  const [table] = tables;
  assert.deepEqual(tables.map(({ name }) => name), ["Kids"]);
  const roster = await read({ type: "OpenTable", organizationId, databaseId: database!.id, tableId: table!.id });
  const store = openAtprotoEventStore(config);
  async function observeStream(stream: string) {
    const history = await store.readStream(stream);
    return {
      version: history.currentStreamVersion.toString(),
      events: history.events.map(({ type, data, metadata }) => ({
        type, data, version: metadata.streamPosition.toString(),
      })),
    };
  }
  return {
    organization, database, roster,
    organizationHistory: await observeStream(organizationStream(organizationId)),
    databaseHistory: await observeStream(databaseStream({ organizationId, databaseId: database!.id })),
  };
}

if (process.argv[2] === "--read") {
  const config = atprotoConfigFromEnv();
  const cells = await openCells({ atproto: config, accountId: "colleen" });
  try {
    process.stdout.write(JSON.stringify(await observeWildflower(cells, config)));
  } finally {
    await cells.close();
  }
}
