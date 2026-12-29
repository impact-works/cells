/// <reference types="vite/client" />
import { useEffect, useState, type MouseEvent } from "react";
import { createRoot } from "react-dom/client";
import { Notice } from "./Notice.js";
import { applicationLink } from "./client.js";
import { Database } from "./Database.js";
import { Home } from "./Home.js";
import { Join } from "./Join.js";
import "./styles.css";

const routePattern = /^\/organizations\/([^/]+)(?:\/databases\/([^/]+)(?:\/tables\/([^/]+))?)?$/;
const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function Screen({ path, navigate }: { path: string; navigate(path: string): void }) {
  if (path === "/") return <Home navigate={navigate} />;
  const [, organization, database, table] = routePattern.exec(path) ?? [];
  const title = path.includes("/tables/") ? "Table unavailable" : path.includes("/databases/") ? "Database unavailable" : "Organization unavailable";
  if (!organization || [organization, database, table].some((id) => id && !uuidPattern.test(id))) {
    return <Notice title={title} />;
  }
  const organizationId = organization.toLowerCase();
  if (!database) return <Home organizationId={organizationId} navigate={navigate} />;
  return <Database path={{ organizationId, databaseId: database.toLowerCase() }} tableId={table?.toLowerCase()} navigate={navigate} />;
}

function App() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const onPop = () => setPath(location.pathname);
    const onPageShow = (event: PageTransitionEvent) => { if (event.persisted) location.reload(); };
    window.addEventListener("popstate", onPop);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);

  function navigate(destination: string) {
    if (location.pathname === destination) return;
    history.pushState(null, "", destination);
    setPath(destination);
  }

  function follow(event: MouseEvent<HTMLDivElement>) {
    const link = applicationLink(event);
    if (!link) return;
    event.preventDefault();
    navigate(link.pathname);
  }

  return <div className="app" onClick={follow}><Screen key={path} path={path} navigate={navigate} /></div>;
}

const joinHost = document.querySelector('meta[name="cells-mode"][content="join"]');
createRoot(document.getElementById("root")!).render(joinHost ? <Join /> : <App />);
