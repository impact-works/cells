import type { PublicView as PublishedView } from "@cells/application";
import { request, useLoad } from "./client.js";
import { Notice } from "./Notice.js";
import mark from "./icon.svg";

function read(signal: AbortSignal) {
  return request<PublishedView>("public-view", { path: location.pathname }, signal);
}

export function PublicView() {
  const { load } = useLoad(read);
  if (load.state === "loading") return <Notice title="Loading View…" loading />;
  if (load.state === "failed") return <Notice title="View unavailable" />;
  const { name, publisher, rows, uri, origin, collection } = load.data;
  return <main className="public-view">
    <header>
      <img src={mark} width="32" height="32" alt="Cells" />
      <div>
        <h1>{name}</h1>
        <p>Published by {publisher}</p>
      </div>
    </header>
    <table className="records" aria-label={name}>
      <colgroup><col className="gutter" /><col /></colgroup>
      <thead><tr><th className="row-number" scope="col" aria-label="Row">#</th><th scope="col">Name</th></tr></thead>
      <tbody>
        {rows.map(({ id, name }, index) => <tr key={id}>
          <th className="row-number" scope="row">{index + 1}</th>
          <td>{name}</td>
        </tr>)}
      </tbody>
    </table>
    <footer>
      <span>{rows.length} {rows.length === 1 ? "record" : "records"}</span>
      <details>
        <summary>AT Protocol</summary>
        <dl>
          <dt>View</dt><dd>{uri}</dd>
          <dt>Group Host</dt><dd>{origin}</dd>
          <dt>Collection</dt><dd>{collection}</dd>
        </dl>
      </details>
    </footer>
  </main>;
}
