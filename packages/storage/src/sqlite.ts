import { SQL } from "@event-driven-io/dumbo";
import { getSQLiteEventStore } from "@event-driven-io/emmett-sqlite";
import { sqlite3EventStoreDriver } from "@event-driven-io/emmett-sqlite/sqlite3";
import type { SystemInvitationEmails, SystemInvitationEmailStatus, StreamStore } from "@cells/application";
import { emmettStreams } from "./emmett.js";

type SQLiteStore = StreamStore & { close(): Promise<void> };

export async function openSQLiteStore(file: string): Promise<SQLiteStore> {
  return (await openSQLite(file)).streams;
}

async function openSQLite(file: string) {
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

  const streams: SQLiteStore = {
    ...emmettStreams(store),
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
  return { streams, pool };
}

export async function openSQLiteJoinStore(file: string): Promise<SQLiteStore & { emails: SystemInvitationEmails }> {
  const { streams, pool } = await openSQLite(file);
  try {
    await pool.execute.command(SQL`
      CREATE TABLE IF NOT EXISTS invitation_emails (
        invitation_id TEXT NOT NULL,
        issue INTEGER NOT NULL,
        status TEXT NOT NULL,
        PRIMARY KEY (invitation_id, issue)
      )
    `);
  } catch (error) {
    await streams.close();
    throw error;
  }

  return {
    ...streams,
    emails: {
      async read(id, issue) {
        const { rows } = await pool.execute.query<{ status: SystemInvitationEmailStatus }>(SQL`
          SELECT status FROM invitation_emails WHERE invitation_id = ${id} AND issue = ${issue}
        `);
        return rows[0]?.status;
      },
      async record(id, issue, status) {
        await pool.execute.command(SQL`
          INSERT INTO invitation_emails (invitation_id, issue, status) VALUES (${id}, ${issue}, ${status})
        `);
      },
    },
  };
}

export type ViewSetup = {
  stream: string; organization: string; collection: string; address: string;
  databaseId: string; tableId: string; account: string; did: string; repo: string; verified: number; blocked: number;
};

// Setup is local to this operator. No Organization or Database event goes here.
export async function openSetupStore(file: string) {
  const pool = sqlite3EventStoreDriver.dumboDriver.createPool({ fileName: file });
  try {
    await pool.execute.command(SQL`CREATE TABLE IF NOT EXISTS organization_setup (
      id TEXT PRIMARY KEY, account TEXT NOT NULL, name TEXT NOT NULL, repo TEXT, ready INTEGER NOT NULL DEFAULT 0
    )`);
    await pool.execute.command(SQL`CREATE TABLE IF NOT EXISTS published_views (
      stream TEXT PRIMARY KEY, organization TEXT NOT NULL, collection TEXT UNIQUE NOT NULL,
      address TEXT UNIQUE NOT NULL, databaseId TEXT NOT NULL, tableId TEXT NOT NULL,
      account TEXT NOT NULL, did TEXT NOT NULL, repo TEXT NOT NULL,
      verified INTEGER NOT NULL DEFAULT 0, blocked INTEGER NOT NULL DEFAULT 0
    )`);
    return {
      close: () => pool.close(),
      async views() {
        return (await pool.execute.query<ViewSetup>(SQL`SELECT * FROM published_views`)).rows;
      },
      async reserveView(v: ViewSetup) {
        await pool.execute.command(SQL`INSERT INTO published_views
          (stream, organization, collection, address, databaseId, tableId, account, did, repo)
          VALUES (${v.stream}, ${v.organization}, ${v.collection}, ${v.address}, ${v.databaseId},
            ${v.tableId}, ${v.account}, ${v.did}, ${v.repo})`);
      },
      async releaseView(stream: string) {
        await pool.execute.command(SQL`DELETE FROM published_views WHERE stream = ${stream} AND verified = 0`);
      },
      async markVerified(stream: string) {
        await pool.execute.command(SQL`UPDATE published_views SET verified = 1 WHERE stream = ${stream}`);
      },
      async block(stream: string) {
        await pool.execute.command(SQL`UPDATE published_views SET blocked = 1 WHERE stream = ${stream}`);
      },
      async get(id: string) {
        return (await pool.execute.query<{ account: string; name: string; repo: string | null; ready: number }>(
          SQL`SELECT account, name, repo, ready FROM organization_setup WHERE id = ${id}`)).rows[0];
      },
      async list(account: string) {
        return (await pool.execute.query<{ id: string }>(
          SQL`SELECT id FROM organization_setup WHERE account = ${account} AND ready = 1 ORDER BY rowid`)).rows;
      },
      async reserve(id: string, account: string, name: string) {
        await pool.execute.command(SQL`INSERT INTO organization_setup (id, account, name) VALUES (${id}, ${account}, ${name})`);
      },
      async connected(id: string, repo: string) {
        await pool.execute.command(SQL`UPDATE organization_setup SET repo = ${repo} WHERE id = ${id}`);
      },
      async complete(id: string) {
        await pool.execute.command(SQL`UPDATE organization_setup SET ready = 1 WHERE id = ${id}`);
      },
    };
  } catch (error) {
    await pool.close();
    throw error;
  }
}

// Keep an exclusive transaction on a dedicated file for the whole process.
// SQLite releases the lock on a crash without a stale pid file.
export async function installationLock(file: string) {
  const { default: sqlite } = await import("sqlite3");
  const db = await new Promise<import("sqlite3").Database>((resolve, reject) => {
    const connection = new sqlite.Database(file, error => error ? reject(error) : resolve(connection));
  });
  const close = () => new Promise<void>((resolve, reject) => db.close(error => error ? reject(error) : resolve()));
  try {
    await new Promise<void>((resolve, reject) => db.exec("BEGIN EXCLUSIVE", error => error ? reject(error) : resolve()));
    return { [Symbol.asyncDispose]: close };
  } catch (error) {
    await close();
    throw error;
  }
}
