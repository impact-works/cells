import { useState, type FormEvent } from "react";
import mark from "./icon.svg";

interface Review {
  handle: string;
  did: string;
  review: string;
}

async function sessionRequest<T>(action: "verify" | "confirm", body: object): Promise<T> {
  const response = await fetch(`/api/session/${action}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error("Sign-in failed");
  return response.json();
}

export function Join() {
  const challenge = location.pathname === "/connect" ? location.hash.slice(1) : "";
  const [review, setReview] = useState<Review>();
  const [approved, setApproved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setError("");
    try {
      setReview(await sessionRequest<Review>("verify", {
        challenge, identifier: fields.get("identifier"), password: fields.get("password"),
      }));
    } catch {
      setError("Couldn’t sign in. Check your credentials or start a new sign-in in your assistant.");
    } finally {
      form.reset();
      setBusy(false);
    }
  }

  async function approve(review: Review) {
    setBusy(true);
    setError("");
    try {
      await sessionRequest("confirm", { challenge, review: review.review });
      history.replaceState(null, "", location.pathname);
      setApproved(true);
      setReview(undefined);
    } catch {
      setError("Couldn’t approve this connection. Start a new sign-in in your assistant.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <header className="home-header"><span className="wordmark"><img src={mark} alt="" />Cells</span></header>
    <main className="join-page">
      <section className="join-panel" aria-labelledby="join-heading">
        {approved ? <>
          <h1 id="join-heading">Connection approved</h1>
          <p>You can close this tab and return to your assistant.</p>
        </> : !challenge ? <>
          <h1 id="join-heading">Connect your assistant</h1>
          <p>Start sign-in from your assistant to connect it to Cells.</p>
        </> : review ? <>
          <h1 id="join-heading">Approve assistant connection?</h1>
          <p>This assistant will use the Cells permissions for this identity.</p>
          <div className="join-identity"><strong>{review.handle}</strong><span>{review.did}</span></div>
          <button className="primary-button" type="button" disabled={busy} onClick={() => void approve(review)}>Approve connection</button>
        </> : <>
          <h1 id="join-heading">Sign in to Cells</h1>
          <p>Sign in to review the identity your assistant will use.</p>
          <form className="join-form" onSubmit={signIn}>
            <label>Handle or email<input name="identifier" autoComplete="username" autoCapitalize="none" required /></label>
            <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
            <button className="primary-button" type="submit" disabled={busy}>Sign in</button>
          </form>
        </>}
        {error && <p role="alert">{error}</p>}
      </section>
    </main>
  </>;
}
