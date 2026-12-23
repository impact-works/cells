import { SQL } from "@event-driven-io/dumbo";
import { isExpectedVersionConflictError } from "@event-driven-io/emmett";
import { getSQLiteEventStore } from "@event-driven-io/emmett-sqlite";
import { sqlite3EventStoreDriver } from "@event-driven-io/emmett-sqlite/sqlite3";
import { type CellsEvent, type StreamStore, VersionConflict } from "@cells/application";

export async function openSQLiteStore(file: string): Promise<StreamStore & { close(): Promise<void> }> {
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
    async append(stream, version, event) {
      try {
        await store.appendToStream(stream, [event], { expectedStreamVersion: version });
      } catch (error) {
        if (isExpectedVersionConflictError(error)) throw new VersionConflict(error);
        throw error;
      }
    },
    async read(stream) {
      const { currentStreamVersion, events } = await store.readStream<CellsEvent>(stream);
      return { version: currentStreamVersion, events: events.map(({ type, data }) => ({ type, data }) as CellsEvent) };
    },
    async listStreams(prefix) {
      const { rows } = await pool.execute.query<{ stream_id: string }>(SQL`
        SELECT stream_id FROM emt_streams
        WHERE substr(stream_id, 1, length(${prefix})) = ${prefix} COLLATE BINARY
          AND is_archived = FALSE
        ORDER BY stream_id
      `);
      return rows.map(({ stream_id }) => stream_id);
    },
    close,
  };
}
