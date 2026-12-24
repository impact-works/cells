import { useCallback, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { PublicationStatus, TablePath, TableView } from "@cells/application";
import { PublicationControl } from "./PublicationControl.js";
import { execute, isUnavailable, query } from "./client.js";

type Draft = {
  id: string;
  name: string;
  confirmSave?: boolean;
  state: "ready" | "saving" | "refreshing" | "failed" | "refresh-failed" | "dismiss-failed";
};

export type GridHandle = { saveBeforeLeaving(): Promise<boolean> | undefined };

type Props = {
  ref: Ref<GridHandle>;
  path: TablePath;
  initialTable: TableView;
  initialPublication: PublicationStatus;
  onUnavailable(): void;
};

export function Grid({ ref, path, initialTable, initialPublication, onUnavailable }: Props) {
  const [table, setTable] = useState(initialTable);
  const [checkingPublication, setCheckingPublication] = useState(false);
  const [draft, setDraft] = useState<Draft>();
  const publication = useRef<PublicationStatus | null>(initialPublication);
  const observePublication = useCallback((status: PublicationStatus | null) => {
    if (!status || (publication.current?.phase === "Private" && status.phase !== "Private")) {
      setDraft((draft) => draft && !draft.confirmSave ? { ...draft, confirmSave: true } : draft);
    }
    publication.current = status;
    setCheckingPublication(status === null);
  }, []);
  const inFlight = useRef<Promise<boolean> | undefined>(undefined);
  const composing = useRef(false);
  const add = useRef<HTMLButtonElement>(null);

  function closeDraft(restoreFocus: boolean) {
    setDraft(undefined);
    if (restoreFocus) requestAnimationFrame(() => add.current?.focus());
  }

  const retryRefresh = draft?.state === "refresh-failed";

  async function finish(original: Draft, action: "explicit" | "automatic" | "dismiss") {
    let acknowledged = retryRefresh;
    const write = action !== "dismiss" && !acknowledged;
    setDraft({ ...original, state: write ? "saving" : "refreshing" });
    try {
      if (write) {
        await execute({ type: "AddRecord", ...path, id: original.id, name: original.name });
        acknowledged = true;
      }
      setTable(await query({ type: "OpenTable", ...path }));
      closeDraft(action !== "automatic");
      return true;
    } catch (error) {
      if (isUnavailable(error)) onUnavailable();
      else {
        const state = acknowledged ? "refresh-failed" : action === "dismiss" ? "dismiss-failed" : "failed";
        setDraft({ ...original, state });
      }
      return false;
    } finally {
      inFlight.current = undefined;
    }
  }

  function save(mode: "explicit" | "automatic") {
    if (!draft?.name.trim() || composing.current) return;
    if (!retryRefresh && (!publication.current || (draft.confirmSave && mode === "automatic"))) return;
    return inFlight.current ??= finish(draft, mode);
  }

  function dismiss() {
    if (inFlight.current || !draft) return;
    if (draft.state === "ready") closeDraft(true);
    else inFlight.current = finish(draft, "dismiss");
  }

  useImperativeHandle(ref, () => ({
    saveBeforeLeaving() {
      if (inFlight.current) return inFlight.current;
      if (!draft?.name.trim()) return undefined;
      if (draft.state === "ready") return save("automatic") ?? Promise.resolve(false);
      return Promise.resolve(false);
    },
  }));

  const problem = draft?.state === "failed" ? "Couldn’t save the record."
    : draft?.state === "refresh-failed" ? "Record saved. Couldn’t refresh the Table."
    : draft?.state === "dismiss-failed" ? "Couldn’t refresh the Table before closing the draft."
    : undefined;
  const message = problem ?? (draft?.state === "ready" && draft.confirmSave
    ? "Review the publication status before saving this record." : undefined);
  const count = table.records.length;
  return (
    <>
      <div className="grid-toolbar">
        <span className="grid-icon" aria-hidden="true" />
        <span className="grid-label">Grid view</span>
        <PublicationControl path={path} initialStatus={initialPublication} disabled={!!draft}
          onUnavailable={onUnavailable} onStatus={observePublication} />
      </div>
      <main className="grid-canvas">
        <div className="grid-scroll">
          <table aria-label="Grid view" className="records">
            <colgroup>
              <col className="gutter" />
              {table.fields.map(({ id }) => <col className="field-column" key={id} />)}
            </colgroup>
            <thead>
              <tr>
                <th className="row-number" scope="col" aria-label="Row">#</th>
                {table.fields.map(({ id, name, type }) => <th key={id} scope="col" data-field-id={id}>
                  <span className="text-icon" title={type} aria-hidden="true">A</span>
                  <span>{name}</span>
                </th>)}
              </tr>
            </thead>
            <tbody>
              {table.records.map(({ id, values }, index) => (
                <tr key={id} data-record-id={id}>
                  <th scope="row" className="row-number">{index + 1}</th>
                  {table.fields.map(({ id: fieldId }) => <td key={fieldId} data-field-id={fieldId} tabIndex={0}>{values[fieldId]}</td>)}
                </tr>
              ))}
              {draft && <tr className="draft-row">
                <th scope="row" className="row-number">{count + 1}</th>
                <td className="draft-cell">
                  <input autoFocus aria-label="Record name" aria-describedby={message ? "save-status" : undefined}
                    placeholder="Enter a name" value={draft.name} readOnly={draft.state !== "ready" || checkingPublication}
                    onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                    onCompositionStart={() => { composing.current = true; }}
                    onCompositionEnd={() => { composing.current = false; }}
                    onBlur={() => { if (draft.state === "ready" && document.hasFocus()) void save("automatic"); }}
                    onKeyDown={(event) => {
                      if (event.nativeEvent.isComposing || composing.current) return;
                      if (event.key === "Enter") {
                        event.preventDefault();
                        void save("explicit");
                      } else if (event.key === "Escape") {
                        event.preventDefault();
                        dismiss();
                      }
                    }} />
                </td>
              </tr>}
              {!draft && <tr className="add-row">
                <td colSpan={table.fields.length + 1}>
                  <button ref={add} disabled={checkingPublication} onClick={() => setDraft({ id: crypto.randomUUID(), name: "", state: "ready" })}>
                    <span aria-hidden="true">+</span> Add record
                  </button>
                </td>
              </tr>}
            </tbody>
          </table>
          {draft?.state === "saving" && <div className="save-message" role="status">Saving…</div>}
          {draft?.state === "refreshing" && <div className="save-message" role="status">Refreshing Table…</div>}
          {draft && message && <div className={problem ? "save-message failed" : "save-message"}>
            <span role={problem ? "alert" : "status"} id="save-status">{message}</span>
            <div className="save-actions">
              <button className="secondary-button" onClick={dismiss}>Cancel</button>
              <button className="primary-button" disabled={!retryRefresh && (checkingPublication || !draft.name.trim())}
                onClick={() => void save("explicit")}>
                {retryRefresh ? "Retry refresh" : problem ? "Retry save" : "Save record"}
              </button>
            </div>
          </div>}
        </div>
        <footer className="grid-footer" aria-live="polite">{count} {count === 1 ? "record" : "records"}</footer>
      </main>
    </>
  );
}
