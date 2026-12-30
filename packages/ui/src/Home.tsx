import { useCallback, useState, type ReactNode } from "react";
import mark from "./icon.svg";
import { CreateDialog } from "./CreateDialog.js";
import { databaseHref, homeHref, query, useLoad } from "./client.js";
import { Notice } from "./Notice.js";

type Props = { account?: ReactNode; organizationId?: string; navigate(path: string): void };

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

export function Home({ organizationId, navigate, account }: Props) {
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
  const notice = (title: string) => <>{account && header}<Notice title={title} /></>;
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
