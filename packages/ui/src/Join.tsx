import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { EmptyOrganizations } from "./Home.js";
import mark from "./icon.svg";

type Review = { handle: string; did: string; review: string };
type BrowserAccount = { id: string; handle: string };
type Invitation = { email: string; handle: string };
const currentRoute = () => location.pathname + location.hash;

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
    {approved ? <Panel>
      <Heading>Connection approved</Heading>
      <p>You can close this tab and return to your assistant.</p>
      {joining && <a href="/">Open Cells</a>}
    </Panel> : (path === "/connect" || joining) && <Connection key={route}
      route={route} challenge={challenge} joining={joining} approved={connectionApproved} />}
    {path?.startsWith("/join/") && <Panel><EmailJoin key={route} link={location.origin + route}
      joined={() => { if (currentRoute() === route) location.replace("/"); }} /></Panel>}
    {path === "/" && <AccountHome />}
  </>;
}

function Connection({ route, challenge, joining, approved }: {
  route: string; challenge: string; joining: boolean; approved(): void;
}) {
  const [review, setReview] = useState<Review>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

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
    </> : review ? <>
      <Heading>Approve assistant connection?</Heading>
      <p>This assistant will use the Cells permissions for this identity.</p>
      <div className="join-identity"><strong>{review.handle}</strong><span>{review.did}</span></div>
      <button className="primary-button" type="button" disabled={busy} onClick={() => void approve(review)}>Approve connection</button>
    </> : joining ? <EmailJoin
      joined={() => prepare(() => request("session/review-account", { challenge }))}
    /> : <Credentials label="Handle or email" busy={busy} submit={(identifier, password) =>
      prepare(() => request("session/verify", { challenge, identifier, password }))}>
      <p>Sign in to review the identity your assistant will use.</p>
    </Credentials>}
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
    {children}
    <form className="join-form" onSubmit={signIn}>
      <label>{label}<input name="identifier" type={email ? "email" : "text"} autoComplete="username" autoCapitalize="none" required /></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
      <button className="primary-button" type="submit" disabled={busy}>Sign in</button>
    </form>
  </>;
}

function EmailJoin({ link: initialLink, joined }: { link?: string; joined(): void | Promise<void> }) {
  const [link, setLink] = useState(initialLink);
  const [invitation, setInvitation] = useState<Invitation>();
  const [emailForm, setEmailForm] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [unusable, setUnusable] = useState(false);
  const [error, setError] = useState("");

  const inspect = useCallback(async (link: string, signal?: AbortSignal) => {
    setBusy(true);
    setError("");
    try {
      setInvitation(await request("join/inspect", { link }, signal));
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

  return <>
    <Heading>{unusable ? "Invitation unavailable" : "Join Cells"}</Heading>
    {!initialLink && !invitation && <>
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
    {invitation && <>
      <p>Invited email <strong>{invitation.email}</strong></p>
      {emailForm ? <>
        <div className="join-identity"><span>Public username</span><strong>{invitation.handle}</strong></div>
        <form className="join-form" onSubmit={accept}>
          <label>Password<input name="password" type="password" autoComplete="new-password" required /></label>
          <button className="primary-button" disabled={busy}>Join Cells</button>
        </form>
      </> : <button className="primary-button" onClick={() => setEmailForm(true)}>Continue with email</button>}
    </>}
    {error && !unusable && <p role="alert">{error}</p>}
  </>;
}

function AccountHome() {
  const [account, setAccount] = useState<BrowserAccount | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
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
  if (!account) return <Panel>
    <Credentials label="Email" email busy={busy} submit={signIn} />
    {error && <p role="alert">{error}</p>}
  </Panel>;

  return <main className="home-content join-home">
    <div className="join-account">
      <dl>
        <dt>Signed in as</dt><dd>{account.handle}</dd>
        <dt>Account ID</dt><dd>{account.id}</dd>
      </dl>
      <button className="secondary-button" disabled={busy} onClick={() => void signOut()}>Sign out</button>
    </div>
    {error && <p role="alert">{error}</p>}
    <EmptyOrganizations />
  </main>;
}
