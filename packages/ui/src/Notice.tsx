import mark from "../../../landing-page/worker/icon.svg";

export function Notice({ title, loading = false }: { title: string; loading?: boolean }) {
  return (
    <main className="notice">
      <img src={mark} alt="" width="36" height="36" />
      <h1 role={loading ? "status" : undefined}>{title}</h1>
      {!loading && <a className="secondary-button" href="/">Back to home</a>}
    </main>
  );
}
