import { useEffect, useRef, useState } from "react";
import type { PublicationPreview, PublicationStatus, TablePath } from "@cells/application";
import { publishView, query, RequestError } from "./client.js";

export function PublicationControl({ path, initialStatus, disabled, onUnavailable, onChecking }: {
  path: TablePath;
  initialStatus: PublicationStatus;
  disabled: boolean;
  onUnavailable(): void;
  onChecking(value: boolean): void;
}) {
  const { organizationId, databaseId, tableId } = path;
  const [status, setStatus] = useState(initialStatus);
  const [checking, setChecking] = useState(false);
  const [review, setReview] = useState<PublicationPreview>();
  const [opening, setOpening] = useState(false);
  const [openingFailed, setOpeningFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!initialStatus.canPublish && initialStatus.phase === "Private") return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const current = await query({ type: "GetPublicationStatus", organizationId, databaseId, tableId },
          AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]));
        if (controller.signal.aborted) return;
        setStatus(current);
        setChecking(false);
        onChecking(false);
        if (!current.canPublish && current.phase === "Private") return;
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof RequestError && error.status === 404) {
          onUnavailable();
          return;
        }
      }
      timer = setTimeout(() => { void poll(); }, 400);
    }
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [organizationId, databaseId, tableId, initialStatus, onUnavailable, onChecking, refresh]);

  async function openReview() {
    setOpening(true);
    setOpeningFailed(false);
    try {
      setReview(await query({ type: "PreviewPublication", ...path }));
    } catch (error) {
      if (error instanceof RequestError && error.status === 404) onUnavailable();
      else setOpeningFailed(true);
    } finally {
      setOpening(false);
    }
  }

  function closeReview(recheck: boolean) {
    setReview(undefined);
    if (recheck) {
      setChecking(true);
      onChecking(true);
      setRefresh((previous) => previous + 1);
    }
    requestAnimationFrame(() => trigger.current?.focus());
  }

  const isPublic = status.phase !== "Private";
  return <>
    {checking && !isPublic && <div className="publication-control" role="status">Checking publication…</div>}
    {!checking && status.canPublish && <div className="publication-control">
      <span>Private</span>
      {openingFailed && <span role="alert">Couldn’t load the summary.</span>}
      <button ref={trigger} className="secondary-button" disabled={disabled || opening}
        onClick={() => void openReview()}>{opening ? "Loading…" : "Publish"}</button>
    </div>}
    {isPublic && <div className="publication-control" role="status" aria-label="Publication status">
      <span className="publication-public">Public</span>
      <span>{status.phase === "Publishing" ? "Publishing…" : status.phase}</span>
      <span className="publication-hint">{status.retrying
        ? "Cells will retry automatically."
        : "New Rooms become public automatically."}</span>
    </div>}
    {review && <PublicationReview preview={review} reviewAgain={setReview} close={closeReview} onUnavailable={onUnavailable} />}
  </>;
}

function PublicationReview({ preview, reviewAgain, close, onUnavailable }: {
  preview: PublicationPreview;
  reviewAgain(preview: PublicationPreview): void;
  close(recheck: boolean): void;
  onUnavailable(): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const [state, setState] = useState<"ready" | "pending" | "stale" | "failed">("ready");
  const inFlight = useRef(false);

  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => { if (state === "stale") cancel.current?.focus(); }, [state]);

  async function confirm() {
    if (inFlight.current) return;
    inFlight.current = true;
    setState("pending");
    try {
      const result = await publishView({
        type: "PublishView", ...preview.path, fieldId: preview.field.id,
        revision: preview.revision, destination: preview.destination,
      });
      if (result.type === "ReviewRequired") {
        reviewAgain(result.preview);
        setState("stale");
      } else close(true);
    } catch (error) {
      if (error instanceof RequestError && error.status === 404) onUnavailable();
      else setState("failed");
    } finally {
      inFlight.current = false;
    }
  }

  return <dialog ref={dialog} className="create-dialog publication-review" aria-labelledby="publication-title"
    onCancel={(event) => { event.preventDefault(); if (!inFlight.current) close(state === "failed"); }}
    onClose={() => { if (!inFlight.current) close(state === "failed"); }}>
    <h2 id="publication-title">Publish the {preview.tableName} Default View?</h2>
    <p className="publication-context">{preview.organizationName} · {preview.databaseName}</p>
    <p>{preview.message}</p>
    {state === "stale" && <p role="status">Rooms changed. Review this updated summary.</p>}
    {state === "failed" && <p role="alert">Couldn’t confirm publication. Try again.</p>}
    <div className="dialog-actions">
      <button ref={cancel} type="button" autoFocus className="secondary-button" disabled={state === "pending"} onClick={() => close(state === "failed")}>Cancel</button>
      <button type="button" className="primary-button" disabled={state === "pending"} onClick={() => void confirm()}>
        {state === "pending" ? "Confirming…" : state === "failed" ? "Retry" : "Publish"}
      </button>
    </div>
  </dialog>;
}
