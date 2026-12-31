/// <reference types="vite/client" />
import { createRoot } from "react-dom/client";
import { PublicView } from "./PublicView.js";
import { Join } from "./Join.js";
import { Workspace } from "./Workspace.js";
import "./styles.css";

const joinHost = document.querySelector('meta[name="cells-mode"][content="join"]');
const publicView = /^\/[^/]+\/views\/[^/]+$/.test(location.pathname);
createRoot(document.getElementById("root")!).render(
  publicView ? <PublicView /> : joinHost ? <Join /> : <Workspace />,
);
