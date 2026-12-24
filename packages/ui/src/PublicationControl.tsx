import { approval } from "@cells/application/review";
import { useEffect, useRef, useState } from "react";
import type { PublicationPreview, PublicationStatus, TablePath } from "@cells/application";
import { isUnavailable, publicationStatus, publishView, query } from "./client.js";
import { useDialog } from "./useDialog.js";

type ReviewOutcome = "cancelled" | "unconfirmed" | "published";

function needsPolling(status: PublicationStatus) {
  return status.canPublish || status.phase !== "Private";
}

export function PublicationControl({ path, initialStatus, disabled, onUnavailable, onStatus }: {
  path: TablePath;
  initialStatus: PublicationStatus;
  disabled: boolean;
  onUnavailable(): void;
  onStatus(status: PublicationStatus | null): void;
}) {
  const { organizationId, databaseId, tableId } = path;
  const [status, setStatus] = useState(initialStatus);
  const [confirmed, setConfirmed] = useState(false);
  const [check, setCheck] = useState<"current" | "checking" | "failed">("current");
  const [review, setReview] = useState<"loading" | "failed" | PublicationPreview>();
  const [refresh, setRefresh] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const activePoll = useRef<AbortController>(null);

  useEffect(() => {
    if (!needsPolling(initialStatus)) return;
    const controller = new AbortController();
    activePoll.current = controller;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const current = await publicationStatus({ organizationId, databaseId, tableId }, controller.signal);
        if (controller.signal.aborted) return;
        setStatus(current);
        setCheck("current");
        onStatus(current);
        if (!needsPolling(current)) return;
      } catch (error) {
        if (controller.signal.aborted) return;
        if (isUnavailable(error)) return onUnavailable();
        setCheck("failed");
        onStatus(null);
      }
      timer = setTimeout(poll, 400);
    }
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [organizationId, databaseId, tableId, initialStatus, onUnavailable, onStatus, refresh]);

  async function openReview() {
    setReview("loading");
    try {
      setReview(await query({ type: "PreviewPublication", ...path }));
    } catch (error) {
      if (isUnavailable(error)) onUnavailable();
      else setReview("failed");
    }
  }

  function closeReview(outcome: ReviewOutcome) {
    setReview(undefined);
    if (outcome === "published") setConfirmed(true);
    if (outcome !== "cancelled") {
      activePoll.current?.abort();
      setCheck("checking");
      onStatus(null);
      setRefresh((previous) => previous + 1);
    }
    requestAnimationFrame(() => trigger.current?.focus());
  }

  const checkMessage = check === "failed" ? "Couldn’t check publication status." : "Checking publication…";
  if (confirmed || status.phase !== "Private") {
    return <div className="publication-control" role="status" aria-label="Publication status">
      <span className="publication-public">Public</span>
      {check === "current" && status.phase !== "Private" ? <>
        <span>{status.phase === "Publishing" ? "Publishing…" : status.phase}</span>
        <span className="publication-hint">{status.retrying
          ? "Cells will retry automatically."
          : "New Rooms and edits appear automatically."}</span>
      </> : <span className="publication-hint">{checkMessage}</span>}
    </div>;
  }

  return <>
    {check !== "current" && <div className="publication-control" role="status">{checkMessage}</div>}
    {check === "current" && status.canPublish && <div className="publication-control">
      <span>Private</span>
      {review === "failed" && <span role="alert">Couldn’t load the summary.</span>}
      <button ref={trigger} className="secondary-button" disabled={disabled || review === "loading"}
        onClick={openReview}>{review === "loading" ? "Loading…" : "Publish"}</button>
    </div>}
    {typeof review === "object" && <PublicationReview preview={review} reviewAgain={setReview} close={closeReview} onUnavailable={onUnavailable} />}
  </>;
}

function PublicationReview({ preview, reviewAgain, close, onUnavailable }: {
  preview: PublicationPreview;
  reviewAgain(preview: PublicationPreview): void;
  close(outcome: ReviewOutcome): void;
  onUnavailable(): void;
}) {
  const { dialog, state, submit, dismiss } = useDialog(
    (failed) => close(failed ? "unconfirmed" : "cancelled"), onUnavailable,
  );
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (state === "stale") cancel.current?.focus(); }, [state]);

  async function confirm() {
    const result = await publishView(approval(preview));
    if (result.type === "ReviewRequired") {
      reviewAgain(result.preview);
      return "stale" as const;
    }
    close("published");
  }

  return <dialog {...dialog} className="create-dialog publication-review" aria-labelledby="publication-title">
    <h2 id="publication-title">Publish the {preview.tableName} Default View?</h2>
    <p className="publication-context">{preview.organizationName} · {preview.databaseName}</p>
    <p>{preview.message}</p>
    {state === "stale" && <p role="status">Rooms changed. Review this updated summary.</p>}
    {state === "failed" && <p role="alert">Couldn’t confirm publication. Try again.</p>}
    <div className="dialog-actions">
      <button ref={cancel} type="button" autoFocus className="secondary-button" disabled={state === "pending"} onClick={dismiss}>Cancel</button>
      <button type="button" className="primary-button" disabled={state === "pending"} onClick={() => void submit(confirm)}>
        {state === "pending" ? "Confirming…" : state === "failed" ? "Retry" : "Publish"}
      </button>
    </div>
  </dialog>;
}
