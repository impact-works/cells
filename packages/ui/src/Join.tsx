import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { accountChanges, displayAccount, request, RequestError } from "./client.js";
import { Workspace } from "./Workspace.js";
import { EmptyOrganizations } from "./Home.js";
import mark from "./icon.svg";

type ProviderIdentity = { handle: string; did: string };
type Review = (ProviderIdentity | { email: string }) & { review: string };
type IdentityReviewResult = ProviderIdentity & { review: string; kind: "join" | "return" | "connection" | "not-joined" };
type IdentityRequest = { kind: "join"; link: string; challenge?: string } | { kind: "return" } | { kind: "connection"; challenge: string };
type BrowserAccount = { id: string } & ({ email: string } | { handle: string });
const currentRoute = () => location.pathname + location.hash;
const oauth = () => Boolean(document.querySelector('meta[name="cells-identity"][content="oauth"]'));

function useJoinAction(initialError = "") {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const run = useCallback(async (message: string, action: () => Promise<void>, signal?: AbortSignal) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch {
      if (!signal?.aborted) setError(message);
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }, []);
  return { busy, error, run, setError };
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
  if (document.querySelector('meta[name="cells-organizations"]') && (path === "/" || path?.startsWith("/organizations/"))) {
    return <AccountHome connected />;
  }
  return <>
    <header className="home-header"><a className="wordmark" href="/"><img src={mark} alt="" />Cells</a></header>
    {path === "/authorize" && <Panel><Authorize key={route} challenge={challenge} /></Panel>}
    {approved ? <Panel><Approved offerHome={joining} /></Panel> : (path === "/connect" || joining) && <Connection key={route}
      route={route} challenge={challenge} joining={joining} approved={connectionApproved} />}
    {path?.startsWith("/join/") && <Panel><SystemInvitationJoin key={route} link={location.origin + route}
      joined={() => { if (currentRoute() === route) location.replace("/"); }} /></Panel>}
    {path === "/identity" && <Panel><IdentityReview /></Panel>}
    {path === "/" && <AccountHome />}
  </>;
}

function Authorize({ challenge }: { challenge: string }) {
  const [action, setAction] = useState("");
  const failed = "Couldn’t confirm permission. Check the status in Cells before trying again.";
  const { run, error, busy } = useJoinAction(challenge ? "" : failed);
  useEffect(() => {
    if (challenge) void run(failed, async () => setAction((await request<{ action: string }>("group/review", { challenge })).action));
  }, [challenge]);
  return <>
    <Heading>Confirm with your provider</Heading>
    {error && <p role="alert">{error}</p>}
    {action && <p>{action}</p>}
    {action && <button className="primary-button" disabled={busy} onClick={() => void run(failed, async () => {
      const next = await request<{ location: string }>("group/start", { challenge });
      location.replace(next.location);
    })}>Continue to provider</button>}
    <a href="/">Back to Cells</a>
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
  const { busy, error, run, setError } = useJoinAction();
  const [existing, setExisting] = useState(false);

  async function prepare(getReview: () => Promise<Review>) {
    if (currentRoute() !== route) return;
    return run("Couldn’t prepare this connection. Check your credentials or start a new sign-in in your assistant.", async () => {
      setReview(await getReview());
    });
  }

  async function approve(review: Review) {
    if (currentRoute() !== route) return;
    return run("Couldn’t approve this connection. Start a new sign-in in your assistant.", async () => {
      await request("session/confirm", { challenge, review: review.review });
      if (currentRoute() === route) approved();
    });
  }

  return <Panel>
    {!challenge ? <>
      <Heading>Connect your assistant</Heading>
      <p>Start sign-in from your assistant to connect it to Cells.</p>
    </> : review ? <ConnectionApproval review={review} busy={busy} approve={() => void approve(review)} />
      : joining ? <SystemInvitationJoin challenge={challenge}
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
  function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    form.reset();
    return submit(String(fields.get("identifier")), String(fields.get("password")));
  }
  return <>
    <Heading>Sign in to Cells</Heading>
    <p>Use fictional credentials for this local installation.</p>
    {children}
    <form className="join-form" onSubmit={signIn}>
      <label>{label}<input name="identifier" type={email ? "email" : "text"} autoComplete="username" autoCapitalize="none" required /></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
      <button className="primary-button" type="submit" disabled={busy}>Sign in</button>
    </form>
  </>;
}

function SystemInvitationJoin({ link: initialLink, challenge, joined }: { link?: string; challenge?: string; joined(): void | Promise<void> }) {
  const [link, setLink] = useState<string>();
  const [email, setEmail] = useState<string>();
  const [existing, setExisting] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const { busy, error, run } = useJoinAction();
  const unusable = Boolean(initialLink && !link && error);

  const inspect = useCallback((link: string, signal?: AbortSignal) =>
    run("This System invitation is unavailable.", async () => {
      await request("join/inspect", { link }, signal);
      if (!signal?.aborted) setLink(link);
    }, signal), [run]);

  useEffect(() => {
    if (!initialLink) return;
    const check = new AbortController();
    void inspect(initialLink, check.signal);
    return () => check.abort();
  }, [initialLink, inspect]);

  function chooseEmail(link: string) {
    return run("This System invitation is unavailable.", async () => {
      const { email } = await request<{ email: string }>("join/email", { link });
      setEmail(email);
    });
  }

  function accept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const route = currentRoute();
    const form = event.currentTarget;
    const password = new FormData(form).get("password");
    form.reset();
    return run("Couldn’t join Cells. Check your System invitation and password.", async () => {
      await request("join/accept", { link, password });
      if (currentRoute() === route) {
        setAccepted(true);
        await joined();
      }
    });
  }

  if (accepted) return <><Heading>Your Account is ready</Heading><a href="/">Open Cells</a></>;
  if (existing && link) {
    return <ExistingSignIn purpose={{ kind: "join", link, challenge }} back={() => setExisting(false)} />;
  }

  return <>
    <Heading>{unusable ? "System invitation unavailable" : "Join Cells"}</Heading>
    {!initialLink && !link && <>
      <p>Paste the personal link from your System invitation email here.</p>
      <form className="join-form" onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const value = String(new FormData(form).get("link")).trim();
        form.reset();
        void inspect(value);
      }}>
        <label>System invitation link<input name="link" type="url" autoComplete="off" required /></label>
        <button className="primary-button" disabled={busy}>Open System invitation</button>
      </form>
    </>}
    {link && <>
      {email ? <>
        <div className="join-identity"><span>Invited email</span><strong>{email}</strong></div>
        <p>Choose a fictional password for this local installation.</p>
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
  const { busy, error, run } = useJoinAction();
  const live = oauth();
  function start(credentials: { handle?: string; password?: string }) {
    const route = currentRoute();
    return run("Couldn’t start sign-in. Check the account details and try again.", async () => {
      const next = await request<{ location: string }>("identity/start", { ...purpose, ...credentials });
      if (currentRoute() === route) location.assign(next.location);
    });
  }

  return <>
    <Heading>Sign in with an existing account</Heading>
    {live ? <>
      <p>Sign in with your provider to verify your AT Protocol account.</p>
      <button className="primary-button" disabled={busy} onClick={() => void start({})}>Continue with Bluesky</button>
    </> : <p>Use a local handle and its fictional password.</p>}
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
      {!live && <label>Local password<input name="password" type="password" autoComplete="off" required /></label>}
      <button className={live ? "secondary-button" : "primary-button"} disabled={busy}>{live ? "Continue with handle" : "Sign in"}</button>
    </form>
    {back && <button className="secondary-button" disabled={busy} onClick={back}>Back</button>}
    {error && <p role="alert">{error}</p>}
  </>;
}

type ReviewStep =
  | IdentityReviewResult
  | (Review & { kind: "join-approval"; challenge: string })
  | { kind: "approved"; offerHome: boolean };

function IdentityReview() {
  const failed = new URLSearchParams(location.search).has("failed");
  const [step, setStep] = useState<ReviewStep>();
  const { busy, error, run, setError } = useJoinAction(failed ? "Couldn’t verify this sign-in." : "");
  useEffect(() => {
    if (failed) return;
    const load = new AbortController();
    void request<IdentityReviewResult>("identity/review", {}, load.signal).then(setStep)
      .catch(() => { if (!load.signal.aborted) setError("Couldn’t open this sign-in review."); });
    return () => load.abort();
  }, [failed]);

  if (!step) return error ? <><Heading>Sign-in unavailable</Heading><p role="alert">{error}</p><a href="/">Open Cells</a></>
    : <Heading>Checking sign-in…</Heading>;
  if (step.kind === "approved") return <Approved offerHome={step.offerHome} />;

  const incomplete = "Couldn’t complete this sign-in. Open your System invitation or start sign-in again.";
  const cancel = () => run(incomplete, async () => {
    try {
      await request("identity/cancel", { review: step.review });
    } catch (error) {
      // An expired or already consumed attempt has nothing left to cancel.
      const returning = step.kind === "return" || step.kind === "not-joined";
      if (!returning || !oauth() || !(error instanceof RequestError && error.status === 403)) throw error;
    }
    location.replace("/");
  });
  const cancelButton = <button className="secondary-button" disabled={busy} onClick={cancel}>Cancel</button>;
  if (step.kind === "not-joined") return <>
    <Heading>You haven’t joined Cells yet</Heading>
    <IdentityDetails {...step} />
    <p>To join with this account, open your System invitation link.</p>
    <p>Don’t have one? Ask @mattwynne.net on Bluesky for an invite.</p>
    {cancelButton}
    {error && <p role="alert">{error}</p>}
  </>;

  const confirm = () =>
    run(incomplete, async () => {
      if (step.kind === "join-approval") {
        await request("session/confirm", { challenge: step.challenge, review: step.review });
        setStep({ kind: "approved", offerHome: true });
        return;
      }

      const { challenge, connected } = await request<{ challenge?: string; connected?: boolean }>(
        "identity/confirm", { review: step.review });
      if (challenge) {
        const review = await request<Review>("session/review-account", { challenge });
        setStep({ ...review, kind: "join-approval", challenge });
      } else if (connected) setStep({ kind: "approved", offerHome: false });
      else location.replace("/");
    });

  return <>
    {step.kind === "join-approval" || step.kind === "connection" ?
      <ConnectionApproval review={step} busy={busy} approve={confirm} />
      : <>
        <Heading>{step.kind === "join" ? "Join with this account?" : "Sign in with this account?"}</Heading>
        <IdentityDetails {...step} />
        <div className="join-actions">
          <button className="primary-button" disabled={busy} onClick={confirm}>{step.kind === "join" ? "Join Cells" : "Sign in"}</button>
          {cancelButton}
        </div>
      </>}
    {error && <p role="alert">{error}</p>}
  </>;
}

function AccountHome({ connected = false }: { connected?: boolean }) {
  const [account, setAccount] = useState<BrowserAccount | null>();
  const { busy, error, run, setError } = useJoinAction();
  const [existing, setExisting] = useState(false);
  useEffect(() => {
    const load = new AbortController();
    void request<{ account: BrowserAccount | null }>("account", undefined, load.signal)
      .then(({ account }) => { displayAccount(account?.id); setAccount(account); })
      .catch(() => { if (!load.signal.aborted) setError("Couldn’t open Cells."); });
    return () => load.abort();
  }, []);

  useEffect(() => {
    if (!connected) return;
    const load = new AbortController();
    function clear() {
      setAccount(undefined);
      location.replace("/");
    }
    async function check() {
      if (!account) return;
      try {
        const next = await request<{ account: BrowserAccount | null }>("account", undefined, load.signal);
        if (!load.signal.aborted && account.id !== next.account?.id) clear();
      } catch { if (!load.signal.aborted) clear(); }
    }
    accountChanges?.addEventListener("message", clear);
    window.addEventListener("focus", check);
    return () => {
      load.abort();
      accountChanges?.removeEventListener("message", clear);
      window.removeEventListener("focus", check);
    };
  }, [connected, account]);

  function signIn(email: string, password: string) {
    return run("Couldn’t sign in. Check your email and password.", async () => {
      const signedIn = await request<BrowserAccount>("session/sign-in", { email, password });
      displayAccount(signedIn.id);
      setAccount(signedIn);
    });
  }

  function signOut() {
    return run("Couldn’t sign out. Try again.", async () => {
      await request("session/sign-out", {});
      if (connected) history.replaceState(null, "", "/");
      displayAccount();
      setAccount(null);
    });
  }

  if (account === undefined) return <Panel><Heading>{error || "Loading Cells…"}</Heading></Panel>;
  if (!account && existing) return <Panel><ExistingSignIn purpose={{ kind: "return" }} back={() => setExisting(false)} /></Panel>;
  if (!account) return <Panel>
    <Credentials label="Email" email busy={busy} submit={signIn} />
    <button className="secondary-button" disabled={busy} onClick={() => setExisting(true)}>Continue with an existing AT Protocol account</button>
    {error && <p role="alert">{error}</p>}
  </Panel>;

  if (connected) {
    return <Workspace account={
      <div className="signed-in">
        <span>{"email" in account ? account.email : account.handle}</span>
        {error && <span role="alert">{error}</span>}
        <button className="secondary-button" disabled={busy} onClick={() => void signOut()}>Sign out</button>
      </div>
    } />;
  }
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
