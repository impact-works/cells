import { useCallback, useState, type ReactNode } from "react";
import mark from "./icon.svg";
import { CreateDialog } from "./CreateDialog.js";
import { databaseHref, homeHref, query, request, useLoad } from "./client.js";
import { Notice } from "./Notice.js";

type Props = { account?: ReactNode; assistants?: boolean; organizationId?: string; navigate(path: string): void };

export function EmptyOrganizations({ create }: { create?: () => void }) {
  return <div className="home-empty">
    <span className="organization-icon empty-icon" aria-hidden="true" />
    <h1>No Organizations yet</h1>
    {create && <>
      <p>Organizations own the Databases you create.</p>
      <button className="primary-button" onClick={create}>
        <span aria-hidden="true">+</span> Create Organization
      </button>
    </>}
  </div>;
}

export function Home({ organizationId, navigate, account, assistants }: Props) {
  const [creation, setCreation] = useState<"Organization" | "Database">();
  const [unavailable, setUnavailable] = useState(false);
  const read = useCallback(async (signal: AbortSignal) => {
    const { organizations, incomplete } = await query({ type: "ListOrganizations" }, signal);
    const selected = organizationId ? organizations.find(({ id }) => id === organizationId) : organizations[0];
    const databases = selected
      ? (await query({ type: "ListDatabases", organizationId: selected.id }, signal)).databases
      : [];
    return { organizations, selected, databases, incomplete };
  }, [organizationId]);
  const { load, reload } = useLoad(read);
  const header = <header className="home-header">
    <a className="wordmark" href="/"><img src={mark} alt="" />Cells</a>
    {account}
  </header>;
  const notice = (title: string) => <>
    {account && header}
    <Notice title={title} />
    {assistants && <div className="home-content"><ConnectedAssistants /></div>}
  </>;
  if (unavailable) return notice("Organization unavailable");
  if (load.state === "loading") return <Notice title="Loading Cells…" loading />;
  if (load.state === "failed") return notice("Couldn’t open Cells");
  const { organizations, selected, databases, incomplete } = load.data;
  if (incomplete && !organizations.length) return notice("Organizations unavailable");
  if (organizationId && !selected) return notice("Organization unavailable");

  function closeCreation(refresh: boolean) {
    setCreation(undefined);
    if (refresh) reload();
  }

  return (
    <>
      {header}
      <div className="home-layout">
        <aside className="organization-rail">
          <nav aria-label="Organizations" className="organization-list">
            <h2>Organizations</h2>
            {incomplete && <p role="alert">Some Organizations are unavailable.</p>}
            {organizations.map(({ id, name }) => (
              <a key={id} href={homeHref(id)} aria-current={selected?.id === id ? "page" : undefined}>
                <span className="organization-icon" aria-hidden="true" />
                <span>{name}</span>
              </a>
            ))}
          </nav>
          {selected && <button className="rail-add" onClick={() => setCreation("Organization")}>
            <span aria-hidden="true">+</span> Create Organization
          </button>}
        </aside>
        <main className="home-content">
          {selected ? (
            <>
              <h1>{selected.name}</h1>
              {account && <p className="organization-role">Organization administrator</p>}
              <div className="database-section">
                <div className="section-heading">
                  <h2 id="databases-heading">Databases</h2>
                  <button className="primary-button" onClick={() => setCreation("Database")}>
                    <span aria-hidden="true">+</span> Create Database
                  </button>
                </div>
                <section className="database-tiles" aria-labelledby="databases-heading">
                  {databases.length === 0 && <div className="database-empty">
                    <span className="grid-icon" aria-hidden="true" />
                    <p>No Databases yet</p>
                  </div>}
                  {databases.map(({ id, name }) => (
                    <a key={id} className="database-tile" href={databaseHref({ organizationId: selected.id, databaseId: id })}>
                      <span className="tile-icon" aria-hidden="true"><span className="grid-icon" /></span>
                      <span>{name}</span>
                    </a>
                  ))}
                </section>
              </div>
            </>
          ) : (
            <EmptyOrganizations create={() => setCreation("Organization")} />
          )}
          {assistants && <ConnectedAssistants />}
        </main>
      </div>
      {creation === "Organization" && <CreateDialog entity={creation}
        command={(id, name) => ({ type: "CreateOrganization", id, name })}
        close={closeCreation}
        created={(id) => navigate(homeHref(id))} />}
      {creation === "Database" && selected && <CreateDialog entity={creation}
        command={(id, name) => ({ type: "CreateDatabase", organizationId: selected.id, id, name })}
        close={closeCreation}
        onUnavailable={() => setUnavailable(true)}
        created={() => closeCreation(true)} />}
    </>
  );
}

type AssistantConnection = { id: string; name: string; createdAt: string; expiresAt: string };
const connectionDate = new Intl.DateTimeFormat(undefined, {
  year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
});

function ConnectedAssistants() {
  const read = useCallback((signal: AbortSignal) => request<{ connections: AssistantConnection[] }>("connections/list", {}, signal), []);
  const { load, reload } = useLoad(read);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const connections = load.state === "loaded" ? load.data.connections : [];
  async function disconnect(id: string) {
    setBusy(true);
    setError("");
    try {
      await request("connections/disconnect", { id });
      reload();
    } catch {
      setError("Couldn’t disconnect this assistant.");
    } finally {
      setBusy(false);
    }
  }
  return <section className="assistant-connections" aria-labelledby="assistant-connections">
    <div className="section-heading">
      <h2 id="assistant-connections">Connected assistants</h2>
      <button className="secondary-button" disabled={busy || load.state === "loading"} onClick={reload}>Refresh connections</button>
    </div>
    {load.state === "loading" && <p role="status">Loading connections…</p>}
    {load.state === "failed" && <p role="alert">Couldn’t load connected assistants.</p>}
    {load.state === "loaded" && (connections.length ? <ul>
      {connections.map(({ id, name, createdAt, expiresAt }) => <li key={id}>
        <div>
          <strong>{name}</strong>
          <p>Connected <time dateTime={createdAt}>{connectionDate.format(new Date(createdAt))}</time></p>
          <p>Expires <time dateTime={expiresAt}>{connectionDate.format(new Date(expiresAt))}</time></p>
          {connections.some(other => other.name === name && other.id !== id) && <p>Connection ID <code>{id.slice(0, 8)}</code></p>}
        </div>
        <button className="secondary-button" disabled={busy} onClick={() => void disconnect(id)}>Disconnect {name}</button>
      </li>)}
    </ul> : <p>No connected assistants.</p>)}
    {error && <p role="alert">{error}</p>}
  </section>;
}
