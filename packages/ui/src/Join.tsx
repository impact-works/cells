import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { accountChanges, displayAccount, request, RequestError } from "./client.js";
import { Workspace } from "./Workspace.js";
import { EmptyOrganizations } from "./Home.js";
import mark from "./icon.svg";

type ProviderIdentity = { handle: string; did: string };
type Review = (ProviderIdentity | { email: string }) & { review: string; client: string };
type IdentityReviewResult = ProviderIdentity & {
  review: string;
  kind: "join" | "return" | "connection" | "not-joined";
  client?: string;
  challenge?: string;
};
type IdentityRequest = { kind: "join"; link: string; challenge?: string } | { kind: "return" } | { kind: "connection"; challenge: string };
type BrowserAccount = { id: string } & ({ email: string } | { handle: string });
const currentRoute = () => location.pathname + location.hash;
const assistantsEnabled = Boolean(document.querySelector('meta[name="cells-assistants"]'));
const connectionJoinHref = (challenge: string) => "/connect/join#" + challenge;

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

function IdentityDetails({ handle, did }: ProviderIdentity) {
  return <div className="join-identity"><strong>{handle}</strong><span>{did}</span></div>;
}

export function Join() {
  const [route, setRoute] = useState(currentRoute);
  useEffect(() => {
    const changed = () => setRoute(currentRoute());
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
  if (document.querySelector('meta[name="cells-organizations"]') && (path === "/" || path?.startsWith("/organizations/"))) {
    return <AccountHome connected />;
  }
  return <>
    <header className="home-header"><a className="wordmark" href="/"><img src={mark} alt="" />Cells</a></header>
    {path === "/group/authorize" && <Panel><Authorize key={route} challenge={challenge} /></Panel>}
    {(path === "/connect" || joining) && <Connection key={route} route={route} challenge={challenge} joining={joining} />}
    {path?.startsWith("/join/") && <Panel><SystemInvitationJoin key={route} link={location.origin + route}
      joined={() => { if (currentRoute() === route) location.replace("/"); }} /></Panel>}
    {path === "/identity" && <Panel><IdentityReview /></Panel>}
    {path === "/" && <AccountHome />}
  </>;
}

function Authorize({ challenge }: { challenge: string }) {
  const [review, setReview] = useState<{ action: string; email?: string }>();
  const failed = "Couldn’t confirm permission. Check the status in Cells before trying again.";
  const { run, error, busy } = useJoinAction(challenge ? "" : failed);
  useEffect(() => {
    if (!challenge) return;
    const load = new AbortController();
    void run(failed, async () => setReview(await request("group/review", { challenge }, load.signal)), load.signal);
    return () => load.abort();
  }, [challenge, run]);
  const email = review?.email;
  return <>
    <Heading>{email ? "Confirm with your password" : "Confirm with your provider"}</Heading>
    {error && <p role="alert">{error}</p>}
    {review && <p>{review.action}</p>}
    {email ? <form className="join-form" onSubmit={event => {
      event.preventDefault();
      const form = event.currentTarget;
      const password = new FormData(form).get("password");
      form.reset();
      void run(failed, async () => {
        const next = await request<{ location: string }>("group/reauthenticate", { challenge, password });
        location.replace(next.location);
      });
    }}>
      <label>Email<input type="email" autoComplete="username" value={email} readOnly /></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
      <button className="primary-button" disabled={busy}>Confirm</button>
    </form> : review && <button className="primary-button" disabled={busy} onClick={() => void run(failed, async () => {
      const next = await request<{ location: string }>("group/start", { challenge });
      location.replace(next.location);
    })}>Continue to provider</button>}
    <a href="/">Back to Cells</a>
  </>;
}

function ConnectionApproval({ review, busy, approve, cancel }: {
  review: Review; busy: boolean; approve(): void; cancel(): void;
}) {
  const name = `Connect ${review.client} as ${"email" in review ? review.email : review.handle}`;
  return <>
    <Heading>{name}?</Heading>
    <p>{review.client} can act as you in Cells using your current permissions.</p>
    {!("email" in review) && <IdentityDetails {...review} />}
    <div className="join-actions">
      <button className="primary-button" type="button" disabled={busy} onClick={approve}>{name}</button>
      <button className="secondary-button" type="button" disabled={busy} onClick={cancel}>Cancel</button>
    </div>
  </>;
}

function Connection({ route, challenge, joining }: { route: string; challenge: string; joining: boolean }) {
  const [client, setClient] = useState<string>();
  const [review, setReview] = useState<Review>();
  const { busy, error, run, setError } = useJoinAction();
  const [existing, setExisting] = useState(false);
  const failed = "Couldn’t open this connection. Start a new sign-in in your assistant.";
  useEffect(() => {
    if (!challenge) return;
    const load = new AbortController();
    void run(failed, async () => {
      const details = await request<{ client: string; review?: Review }>("session/details", { challenge }, load.signal);
      if (!load.signal.aborted) {
        setClient(details.client);
        setReview(details.review);
      }
    }, load.signal);
    return () => load.abort();
  }, [challenge, run]);

  async function prepare(identifier: string, password: string) {
    if (currentRoute() !== route) return;
    return run("Couldn’t prepare this connection. Check your credentials or start a new sign-in in your assistant.", async () => {
      setReview(await request("session/verify", { challenge, identifier, password }));
    });
  }

  async function complete(endpoint: string, body: object) {
    if (currentRoute() !== route) return;
    return run(failed, async () => {
      const next = await request<{ location: string }>(endpoint, body);
      if (currentRoute() === route) location.replace(next.location);
    });
  }

  const cancel = () => void complete("session/cancel", { challenge });
  return <Panel>
    {!challenge ? <>
      <Heading>Connect your assistant</Heading>
      <p>Start sign-in from your assistant to connect it to Cells.</p>
    </> : !client ? <Heading>{error ? "Connection unavailable" : "Opening connection…"}</Heading>
      : review ? <ConnectionApproval review={review} busy={busy} cancel={cancel}
        approve={() => void complete("session/confirm", { challenge, review: review.review })} />
      : <>
        {joining ? <SystemInvitationJoin challenge={challenge} client={client} joined={() => location.replace("/")} />
          : existing ? <ExistingSignIn purpose={{ kind: "connection", challenge }} back={() => setExisting(false)} />
          : <>
            <Credentials busy={busy} submit={prepare}>
              <p>Sign in to connect {client}. It can act as you in Cells using your current permissions.</p>
            </Credentials>
            <button className="secondary-button" disabled={busy} onClick={() => {
              setError("");
              setExisting(true);
            }}>Continue with an existing AT Protocol account</button>
            <a href={connectionJoinHref(challenge)}>Use a System invitation</a>
          </>}
        <button className="secondary-button" type="button" disabled={busy} onClick={cancel}>Cancel</button>
      </>}
    {error && <p role="alert">{error}</p>}
  </Panel>;
}

function Credentials({ busy, submit, children }: {
  busy: boolean; submit(email: string, password: string): Promise<void>; children?: ReactNode;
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
      <label>Email<input name="identifier" type="email" autoComplete="username" autoCapitalize="none" required /></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
      <button className="primary-button" type="submit" disabled={busy}>Sign in</button>
    </form>
  </>;
}

function SystemInvitationJoin({ link: initialLink, challenge, client, joined }: {
  link?: string; challenge?: string; client?: string; joined(): void | Promise<void>;
}) {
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
      const next = await request<{ location?: string }>("join/accept", { link, password, challenge });
      if (currentRoute() === route) {
        if (next.location) return location.replace(next.location);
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
        {client && <p>{client} can act as you in Cells using your current permissions.</p>}
        <form className="join-form" onSubmit={accept}>
          <label>Password<input name="password" type="password" autoComplete="new-password" required /></label>
          <button className="primary-button" disabled={busy}>{client ? "Join Cells and connect " + client : "Join Cells"}</button>
        </form>
      </> : <>
        <button className="primary-button" disabled={busy} onClick={() => void chooseEmail(link)}>Continue with email</button>
        <button className="secondary-button" disabled={busy} onClick={() => setExisting(true)}>Continue with an existing AT Protocol account</button>
      </>}
    </>}
    {error && !unusable && <p role="alert">{error}</p>}
  </>;
}

function ExistingSignIn({ purpose, publication, back }: { purpose: IdentityRequest; publication?: string; back?(): void }) {
  const { busy, error, run } = useJoinAction();
  function start(handle: string) {
    const route = currentRoute();
    return run("Couldn’t start sign-in. Check the account details and try again.", async () => {
      const next = publication
        ? await request<{ location: string }>("group/identity", { handle, path: publication })
        : await request<{ location: string }>("identity/start", { ...purpose, handle });
      if (currentRoute() === route) location.assign(next.location);
    });
  }

  return <>
    <Heading>Sign in with an existing account</Heading>
    <p>Enter your AT Protocol handle to continue to your provider.</p>
    <form className="join-form" onSubmit={(event) => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      void start(String(fields.get("handle")).trim());
    }}>
      <label>Handle<input name="handle" autoComplete="off" autoCapitalize="none" required /></label>
      <button className="primary-button" disabled={busy}>Continue with handle</button>
    </form>
    {back && <button className="secondary-button" disabled={busy} onClick={back}>Back</button>}
    {error && <p role="alert">{error}</p>}
  </>;
}

function IdentityReview() {
  const failed = new URLSearchParams(location.search).has("failed");
  const [step, setStep] = useState<IdentityReviewResult>();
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
  const incomplete = "Couldn’t complete this sign-in. Open your System invitation or start sign-in again.";
  const cancel = () => run(incomplete, async () => {
    try {
      const next = await request<{ location?: string }>("identity/cancel", { review: step.review });
      if (next.location) return location.replace(next.location);
    } catch (error) {
      // An expired or already consumed attempt has nothing left to cancel.
      const returning = step.kind === "return" || step.kind === "not-joined";
      if (!returning || !(error instanceof RequestError && error.status === 403)) throw error;
    }
    location.replace("/");
  });
  const cancelButton = <button className="secondary-button" disabled={busy} onClick={cancel}>Cancel</button>;
  if (step.kind === "not-joined") return <>
    <Heading>You haven’t joined Cells yet</Heading>
    <IdentityDetails {...step} />
    <p>To join with this account, open your System invitation link.</p>
    <p>Don’t have one? Ask @mattwynne.net on Bluesky for an invite.</p>
    {step.challenge && <a href={connectionJoinHref(step.challenge)}>Use a System invitation</a>}
    {cancelButton}
    {error && <p role="alert">{error}</p>}
  </>;

  const confirm = () =>
    run(incomplete, async () => {
      const next = await request<{ location?: string }>("identity/confirm", { review: step.review });
      location.replace(next.location ?? "/");
    });

  return <>
    {step.kind === "connection" && step.client ?
      <ConnectionApproval review={{ ...step, client: step.client }} busy={busy} approve={confirm} cancel={cancel} />
      : <>
        <Heading>{step.kind === "join" ? "Join with this account?" : "Sign in with this account?"}</Heading>
        <IdentityDetails {...step} />
        {step.client && <p>{step.client} can act as you in Cells using your current permissions.</p>}
        <div className="join-actions">
          <button className="primary-button" disabled={busy} onClick={confirm}>
            {step.kind === "join" ? step.client ? "Join Cells and connect " + step.client : "Join Cells" : "Sign in"}
          </button>
          {cancelButton}
        </div>
      </>}
    {error && <p role="alert">{error}</p>}
  </>;
}

function AccountHome({ connected = false }: { connected?: boolean }) {
  const [account, setAccount] = useState<BrowserAccount | null>();
  const [groupReturn, setGroupReturn] = useState<{ hint: string; publication?: string }>();
  const { busy, error, run, setError } = useJoinAction();
  const [existing, setExisting] = useState(false);
  useEffect(() => {
    const load = new AbortController();
    void request<{ account: BrowserAccount | null }>("account", undefined, load.signal)
      .then(({ account }) => {
        if (load.signal.aborted) return;
        if (location.hash === "#group-confirmed") {
          if (!account) {
            const needsReview = new URLSearchParams(location.search).get("review") === "publication";
            setGroupReturn(needsReview
              ? { hint: "Sign in to review the publication again.", publication: location.pathname + location.search }
              : { hint: "Sign in to check the result in Cells." });
          }
          history.replaceState(null, "", location.pathname + location.search);
        }
        displayAccount(account?.id);
        setAccount(account);
      })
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
      setGroupReturn(undefined);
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
  if (!account && existing) return <Panel>
    <ExistingSignIn purpose={{ kind: "return" }} publication={groupReturn?.publication} back={() => setExisting(false)} />
  </Panel>;
  if (!account) return <Panel>
    <Credentials busy={busy} submit={signIn}>
      {groupReturn && <p role="status">{groupReturn.hint}</p>}
    </Credentials>
    <button className="secondary-button" disabled={busy} onClick={() => setExisting(true)}>Continue with an existing AT Protocol account</button>
    {error && <p role="alert">{error}</p>}
  </Panel>;

  if (connected) {
    return <Workspace assistants={assistantsEnabled} account={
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
