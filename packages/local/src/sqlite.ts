import { SQL } from "@event-driven-io/dumbo";
import { isExpectedVersionConflictError } from "@event-driven-io/emmett";
import { getSQLiteEventStore } from "@event-driven-io/emmett-sqlite";
import { sqlite3EventStoreDriver } from "@event-driven-io/emmett-sqlite/sqlite3";
import { type OrganizationEvent, type OrganizationStore, VersionConflict } from "@cells/application";

const streamPrefix = "Organization-";

export async function openSQLiteStore(file: string): Promise<OrganizationStore & { close(): Promise<void> }> {
  const driver = sqlite3EventStoreDriver;
  const pool = driver.dumboDriver.createPool({ fileName: file });
  // rc.2's generic driver constraint rejects its own concrete SQLite driver and pool.
  // @ts-expect-error Verified together in the file-backed storage contract tests.
  const store = getSQLiteEventStore({ driver, fileName: file, pool });

  async function close() {
    try {
      await store.close();
    } finally {
      await pool.close();
    }
  }

  try {
    await store.schema.migrate();
  } catch (error) {
    await close();
    throw error;
  }

  return {
    async append(id, version, event) {
      try {
        await store.appendToStream(streamPrefix + id, [event], { expectedStreamVersion: version });
      } catch (error) {
        if (isExpectedVersionConflictError(error)) throw new VersionConflict(error);
        throw error;
      }
    },
    async read(id) {
      const { currentStreamVersion, events } = await store.readStream<OrganizationEvent>(streamPrefix + id);
      return { version: currentStreamVersion, events: events.map(({ type, data }) => ({ type, data }) as OrganizationEvent) };
    },
    async organizationIds() {
      const { rows } = await pool.execute.query<{ stream_id: string }>(SQL`
        SELECT stream_id FROM emt_streams
        WHERE stream_type = 'Organization' AND is_archived = FALSE
        ORDER BY stream_id
      `);
      return rows.map((row) => row.stream_id.slice(streamPrefix.length));
    },
    close,
  };
}
