import { useCallback, useRef, useState, type MouseEvent } from "react";
import type { DatabasePath } from "@cells/application";
import mark from "./icon.svg";
import { CreateDialog } from "./CreateDialog.js";
import { Grid, type GridHandle } from "./Grid.js";
import { Notice } from "./Notice.js";
import { applicationLink, databaseHref, query, RequestError, tableHref, useLoad } from "./client.js";

type Props = { path: DatabasePath; tableId?: string; navigate(path: string): void };

export function Database({ path, tableId, navigate }: Props) {
  const [creating, setCreating] = useState(false);
  const [revision, setRevision] = useState(0);
  const [unavailable, setUnavailable] = useState(false);
  const grid = useRef<GridHandle>(null);
  const hideUnavailable = useCallback(() => setUnavailable(true), []);
  const revealActiveTab = useCallback((tab: HTMLAnchorElement | null) => {
    tab?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, []);
  const { organizationId, databaseId } = path;
  const read = useCallback(async (signal: AbortSignal) => {
    const [list, tableList, table, publication] = await Promise.all([
      query({ type: "ListDatabases", organizationId }, signal),
      query({ type: "ListTables", organizationId, databaseId }, signal),
      tableId ? query({ type: "OpenTable", organizationId, databaseId, tableId }, signal) : undefined,
      tableId ? query({ type: "GetPublicationStatus", organizationId, databaseId, tableId },
        AbortSignal.any([signal, AbortSignal.timeout(10_000)])) : undefined,
    ]);
    const database = list.databases.find(({ id }) => id === databaseId);
    if (!database) throw new RequestError(404);
    return { database, tables: tableList.tables, table, publication };
  }, [organizationId, databaseId, tableId]);

  function follow(event: MouseEvent<HTMLDivElement>) {
    const link = applicationLink(event);
    const current = location.pathname;
    if (!link || current === link.pathname) return;
    const saved = grid.current?.saveBeforeLeaving();
    if (!saved) return;
    event.preventDefault();
    void saved.then((canLeave) => {
      if (canLeave && location.pathname === current) navigate(link.pathname);
    });
  }

  function createTable() {
    const saved = grid.current?.saveBeforeLeaving();
    if (!saved) setCreating(true);
    else void saved.then((canLeave) => { if (canLeave) setCreating(true); });
  }

  const load = useLoad(read, revision);
  if (unavailable) return <Notice title={tableId ? "Table unavailable" : "Database unavailable"} />;
  if (load.state === "loading") return <Notice title={tableId ? "Loading Table…" : "Loading Database…"} loading />;
  if (load.state === "failed") {
    const entity = tableId ? "Table" : "Database";
    const error = load.error;
    return <Notice title={error instanceof RequestError && error.status === 404
      ? `${entity} unavailable` : `Couldn’t open ${entity}`} />;
  }
  const { database, tables, table, publication } = load.data;
  return (
    <div className="database" onClick={follow}>
      <header className="database-header">
        <a className="brand-home" href="/" aria-label="Cells home"><img src={mark} alt="" /></a>
        <h1><a href={databaseHref(path)}>{database.name}</a></h1>
      </header>
      <nav className="table-tabs" aria-label="Tables">
        <div className="table-links">
          {tables.map(({ id, name }) => (
            <a key={id} href={tableHref({ ...path, tableId: id })}
              aria-current={id === tableId ? "page" : undefined} ref={id === tableId ? revealActiveTab : undefined}>
              <span>{name}</span>
            </a>
          ))}
        </div>
        <button className="table-add" onClick={createTable}>
          <span aria-hidden="true">+</span> Create Table
        </button>
      </nav>
      {table && tableId && publication ? <Grid ref={grid} path={{ ...path, tableId }} initialTable={table} initialPublication={publication}
        onUnavailable={hideUnavailable} /> : (
        <main className="database-blank">
          <span className="grid-icon empty-icon" aria-hidden="true" />
          <h2>{tables.length ? "Choose a Table" : "No Tables yet"}</h2>
          <p>{tables.length ? "Open a Table from the tabs above." : "Create a Table to start adding records."}</p>
        </main>
      )}
      {creating && <CreateDialog entity="Table"
        command={(id, name) => ({ type: "CreateTable", ...path, id, name })}
        close={(refresh) => {
          setCreating(false);
          if (refresh) setRevision((previous) => previous + 1);
        }}
        onUnavailable={() => setUnavailable(true)}
        created={(id) => navigate(tableHref({ ...path, tableId: id }))} />}
    </div>
  );
}
