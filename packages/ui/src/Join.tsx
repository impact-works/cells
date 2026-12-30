import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { EmptyOrganizations } from "./Home.js";
import mark from "./icon.svg";

type ProviderIdentity = { handle: string; did: string };
type Review = (ProviderIdentity | { email: string }) & { review: string };
type IdentityReviewResult = ProviderIdentity & { review: string; kind: "join" | "return" | "connection" };
type IdentityRequest = { kind: "join"; link: string; challenge?: string } | { kind: "return" } | { kind: "connection"; challenge: string };
type BrowserAccount = { id: string } & ({ email: string } | { handle: string });
const currentRoute = () => location.pathname + location.hash;
const oauth = () => Boolean(document.querySelector('meta[name="cells-identity"][content="oauth"]'));

async function request<T>(path: string, body?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    ...(body && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    signal,
  });
  if (!response.ok) throw new Error("Cells request failed");
  return response.json();
}

function Panel({ children }: { children: ReactNode }) {
  return <main className="join-page"><section className="join-panel" aria-labelledby="join-heading">
    {children}
  </section></main>;
}

function Heading({ children }: { children: ReactNode }) {
  return <h1 id="join-heading">{children}</h1>;
}

function Approved({ offerHome }: { offerHome?: boolean }) {
  return <>
    <Heading>Connection approved</Heading>
    <p>You can close this tab and return to your assistant.</p>
    {offerHome && <a href="/">Open Cells</a>}
  </>;
}

function IdentityDetails({ handle, did }: ProviderIdentity) {
  return <div className="join-identity"><strong>{handle}</strong><span>{did}</span></div>;
}

export function Join() {
  const [{ route, approved }, setScreen] = useState(() => ({ route: currentRoute(), approved: false }));
  useEffect(() => {
    const changed = () => setScreen({ route: currentRoute(), approved: false });
    const restored = (event: PageTransitionEvent) => { if (event.persisted) location.reload(); };
    window.addEventListener("hashchange", changed);
    window.addEventListener("popstate", changed);
    window.addEventListener("pageshow", restored);
    return () => {
      window.removeEventListener("hashchange", changed);
      window.removeEventListener("popstate", changed);
      window.removeEventListener("pageshow", restored);
    };
  }, []);

  const [path, challenge = ""] = route.split("#", 2);
  const joining = path === "/connect/join";
  function connectionApproved() {
    history.replaceState(null, "", location.pathname);
    setScreen({ route: currentRoute(), approved: true });
  }
  return <>
    <header className="home-header"><a className="wordmark" href="/"><img src={mark} alt="" />Cells</a></header>
    {approved ? <Panel><Approved offerHome={joining} /></Panel> : (path === "/connect" || joining) && <Connection key={route}
      route={route} challenge={challenge} joining={joining} approved={connectionApproved} />}
    {path?.startsWith("/join/") && <Panel><InvitationJoin key={route} link={location.origin + route}
      joined={() => { if (currentRoute() === route) location.replace("/"); }} /></Panel>}
    {path === "/identity" && <Panel><IdentityReview /></Panel>}
    {path === "/" && <AccountHome />}
  </>;
}

function ConnectionApproval({ review, busy, approve }: { review: Review; busy: boolean; approve(): void }) {
  return <>
    <Heading>Approve assistant connection?</Heading>
    <p>This assistant will use the Cells permissions for this identity.</p>
    {"email" in review ? <div className="join-identity"><strong>{review.email}</strong></div> : <IdentityDetails {...review} />}
    <button className="primary-button" type="button" disabled={busy} onClick={approve}>Approve connection</button>
  </>;
}

function Connection({ route, challenge, joining, approved }: {
  route: string; challenge: string; joining: boolean; approved(): void;
}) {
  const [review, setReview] = useState<Review>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [existing, setExisting] = useState(false);

  async function prepare(getReview: () => Promise<Review>) {
    if (currentRoute() !== route) return;
    setBusy(true);
    setError("");
    try {
      setReview(await getReview());
    } catch {
      setError("Couldn’t prepare this connection. Check your credentials or start a new sign-in in your assistant.");
    } finally {
      setBusy(false);
    }
  }

  async function approve(review: Review) {
    if (currentRoute() !== route) return;
    setBusy(true);
    setError("");
    try {
      await request("session/confirm", { challenge, review: review.review });
      if (currentRoute() === route) approved();
    } catch {
      setError("Couldn’t approve this connection. Start a new sign-in in your assistant.");
    } finally {
      setBusy(false);
    }
  }

  return <Panel>
    {!challenge ? <>
      <Heading>Connect your assistant</Heading>
      <p>Start sign-in from your assistant to connect it to Cells.</p>
    </> : review ? <ConnectionApproval review={review} busy={busy} approve={() => void approve(review)} />
      : joining ? <InvitationJoin challenge={challenge}
      joined={() => prepare(() => request("session/review-account", { challenge }))}
    /> : existing ? <ExistingSignIn purpose={{ kind: "connection", challenge }} back={() => setExisting(false)} />
      : <>
        <Credentials label="Handle or email" busy={busy} submit={(identifier, password) =>
          prepare(() => request("session/verify", { challenge, identifier, password }))}>
          <p>Sign in to review the identity your assistant will use.</p>
        </Credentials>
        {oauth() && <button className="secondary-button" disabled={busy} onClick={() => {
          setError("");
          setExisting(true);
        }}>Continue with an existing AT Protocol account</button>}
      </>}
    {error && <p role="alert">{error}</p>}
  </Panel>;
}

function Credentials({ label, email, busy, submit, children }: {
  label: string; email?: boolean; busy: boolean; submit(identifier: string, password: string): Promise<void>; children?: ReactNode;
}) {
  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    form.reset();
    await submit(String(fields.get("identifier")), String(fields.get("password")));
  }
  return <>
    <Heading>Sign in to Cells</Heading>
    <p>Use fictional credentials for this local demo.</p>
    {children}
    <form className="join-form" onSubmit={signIn}>
      <label>{label}<input name="identifier" type={email ? "email" : "text"} autoComplete="username" autoCapitalize="none" required /></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
      <button className="primary-button" type="submit" disabled={busy}>Sign in</button>
    </form>
  </>;
}

function InvitationJoin({ link: initialLink, challenge, joined }: { link?: string; challenge?: string; joined(): void | Promise<void> }) {
  const [link, setLink] = useState<string>();
  const [email, setEmail] = useState<string>();
  const [existing, setExisting] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [unusable, setUnusable] = useState(false);
  const [error, setError] = useState("");

  const inspect = useCallback(async (link: string, signal?: AbortSignal) => {
    setBusy(true);
    setError("");
    try {
      await request("join/inspect", { link }, signal);
      setLink(link);
    } catch {
      if (!signal?.aborted) {
        setUnusable(Boolean(initialLink));
        setError("This Invitation is unavailable.");
      }
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }, [initialLink]);

  useEffect(() => {
    if (!initialLink) return;
    const check = new AbortController();
    void inspect(initialLink, check.signal);
    return () => check.abort();
  }, [initialLink, inspect]);

  async function chooseEmail(link: string) {
    setBusy(true);
    setError("");
    try {
      const { email } = await request<{ email: string }>("join/email", { link });
      setEmail(email);
    } catch {
      setError("This Invitation is unavailable.");
    } finally {
      setBusy(false);
    }
  }

  async function accept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const route = currentRoute();
    const form = event.currentTarget;
    const password = new FormData(form).get("password");
    form.reset();
    setBusy(true);
    setError("");
    try {
      await request("join/accept", { link, password });
      if (currentRoute() === route) {
        setAccepted(true);
        await joined();
      }
    } catch {
      setError("Couldn’t join Cells. Check your Invitation and password.");
    } finally {
      setBusy(false);
    }
  }

  if (accepted) return <><Heading>Your Account is ready</Heading><a href="/">Open Cells</a></>;
  if (existing && link) {
    return <ExistingSignIn purpose={{ kind: "join", link, challenge }} back={() => setExisting(false)} />;
  }

  return <>
    <Heading>{unusable ? "Invitation unavailable" : "Join Cells"}</Heading>
    {!initialLink && !link && <>
      <p>Paste the personal link from your Invitation email here.</p>
      <form className="join-form" onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const value = String(new FormData(form).get("link")).trim();
        form.reset();
        void inspect(value);
      }}>
        <label>Invitation link<input name="link" type="url" autoComplete="off" required /></label>
        <button className="primary-button" disabled={busy}>Open Invitation</button>
      </form>
    </>}
    {link && <>
      {email ? <>
        <div className="join-identity"><span>Invited email</span><strong>{email}</strong></div>
        <p>Choose a fictional password for this local demo.</p>
        <form className="join-form" onSubmit={accept}>
          <label>Password<input name="password" type="password" autoComplete="new-password" required /></label>
          <button className="primary-button" disabled={busy}>Join Cells</button>
        </form>
      </> : <>
        <button className="primary-button" disabled={busy} onClick={() => void chooseEmail(link)}>Continue with email</button>
        <button className="secondary-button" disabled={busy} onClick={() => setExisting(true)}>Continue with an existing AT Protocol account</button>
      </>}
    </>}
    {error && !unusable && <p role="alert">{error}</p>}
  </>;
}

function ExistingSignIn({ purpose, back }: { purpose: IdentityRequest; back?(): void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const live = oauth();
  async function start(credentials: { handle?: string; password?: string }) {
    const route = currentRoute();
    setBusy(true);
    setError("");
    try {
      const next = await request<{ location: string }>("identity/start", { ...purpose, ...credentials });
      if (currentRoute() === route) location.assign(next.location);
    } catch {
      setError("Couldn’t start sign-in. Check the account details and try again.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <Heading>Sign in with an existing account</Heading>
    {live ? <>
      <p>Sign in with your provider to verify your AT Protocol account.</p>
      <button className="primary-button" disabled={busy} onClick={() => void start({})}>Continue with Bluesky</button>
    </> : <p>Use only the seeded demo handle and its fictional password.</p>}
    <form className="join-form" onSubmit={(event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const fields = new FormData(form);
      const handle = String(fields.get("handle")).trim();
      const password = live ? undefined : String(fields.get("password"));
      if (!live) form.reset();
      void start({ handle, password });
    }}>
      <label>Handle<input name="handle" autoComplete="off" autoCapitalize="none" required /></label>
      {!live && <label>Demo password<input name="password" type="password" autoComplete="off" required /></label>}
      <button className={live ? "secondary-button" : "primary-button"} disabled={busy}>{live ? "Continue with handle" : "Sign in"}</button>
    </form>
    {back && <button className="secondary-button" disabled={busy} onClick={back}>Back</button>}
    {error && <p role="alert">{error}</p>}
  </>;
}

function IdentityReview() {
  const failed = new URLSearchParams(location.search).has("failed");
  const [review, setReview] = useState<IdentityReviewResult>();
  const [connection, setConnection] = useState<Review & { challenge: string }>();
  const [approved, setApproved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(failed ? "Couldn’t verify this sign-in." : "");
  useEffect(() => {
    if (failed) return;
    const load = new AbortController();
    void request<IdentityReviewResult>("identity/review", {}, load.signal).then(setReview)
      .catch(() => { if (!load.signal.aborted) setError("Couldn’t open this sign-in review."); });
    return () => load.abort();
  }, [failed]);

  async function finish(action: "confirm" | "cancel") {
    if (!review) return;
    setBusy(true);
    setError("");
    try {
      if (connection) {
        await request("session/confirm", { challenge: connection.challenge, review: connection.review });
        setApproved(true);
      } else {
        const result = await request<{ challenge?: string; connected?: boolean }>(
          `identity/${action}`, { review: review.review });
        if (action === "cancel") location.replace("/");
        else if (result.challenge) {
          const { challenge } = result;
          setConnection({ challenge, ...await request<Review>("session/review-account", { challenge }) });
        }
        else if (result.connected) setApproved(true);
        else location.replace("/");
      }
    } catch {
      setError("Couldn’t complete this sign-in. Open your Invitation or start sign-in again.");
    } finally {
      setBusy(false);
    }
  }

  if (approved) return <Approved offerHome={Boolean(connection)} />;
  if (!review) return error ? <><Heading>Sign-in unavailable</Heading><p role="alert">{error}</p><a href="/">Open Cells</a></>
    : <Heading>Checking sign-in…</Heading>;
  return <>
    {connection || review.kind === "connection" ?
      <ConnectionApproval review={connection ?? review} busy={busy} approve={() => void finish("confirm")} />
      : <>
        <Heading>{review.kind === "join" ? "Join with this account?" : "Sign in with this account?"}</Heading>
        <IdentityDetails {...review} />
        <div className="join-actions">
          <button className="primary-button" disabled={busy} onClick={() => void finish("confirm")}>{review.kind === "join" ? "Join Cells" : "Sign in"}</button>
          <button className="secondary-button" disabled={busy} onClick={() => void finish("cancel")}>Cancel</button>
        </div>
      </>}
    {error && <p role="alert">{error}</p>}
  </>;
}

function AccountHome() {
  const [account, setAccount] = useState<BrowserAccount | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [existing, setExisting] = useState(false);
  useEffect(() => {
    const load = new AbortController();
    void request<{ account: BrowserAccount | null }>("account", undefined, load.signal)
      .then(({ account }) => setAccount(account))
      .catch(() => { if (!load.signal.aborted) setError("Couldn’t open Cells."); });
    return () => load.abort();
  }, []);

  async function signIn(email: string, password: string) {
    setBusy(true);
    setError("");
    try {
      setAccount(await request<BrowserAccount>("session/sign-in", { email, password }));
    } catch {
      setError("Couldn’t sign in. Check your email and password.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    setError("");
    try {
      await request("session/sign-out", {});
      setAccount(null);
    } catch {
      setError("Couldn’t sign out. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (account === undefined) return <Panel><Heading>{error || "Loading Cells…"}</Heading></Panel>;
  if (!account && existing) return <Panel><ExistingSignIn purpose={{ kind: "return" }} back={() => setExisting(false)} /></Panel>;
  if (!account) return <Panel>
    <Credentials label="Email" email busy={busy} submit={signIn} />
    <button className="secondary-button" disabled={busy} onClick={() => setExisting(true)}>Continue with an existing AT Protocol account</button>
    {error && <p role="alert">{error}</p>}
  </Panel>;

  return <main className="home-content join-home">
    <div className="join-account">
      <dl>
        <dt>Signed in as</dt><dd>{"email" in account ? account.email : account.handle}</dd>
        <dt>Account ID</dt><dd>{account.id}</dd>
      </dl>
      <button className="secondary-button" disabled={busy} onClick={() => void signOut()}>Sign out</button>
    </div>
    {error && <p role="alert">{error}</p>}
    <EmptyOrganizations />
  </main>;
}
