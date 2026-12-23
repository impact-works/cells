import { useCallback, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { PublicationStatus, TablePath, TableView } from "@cells/application";
import { PublicationControl } from "./PublicationControl.js";
import { execute, query, RequestError } from "./client.js";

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

  function finish(action: "save" | "refresh" | "dismiss", restoreFocus: boolean) {
    if (inFlight.current) return inFlight.current;
    if (!draft) return Promise.resolve(true);
    const original = draft;
    let acknowledged = original.state === "refresh-failed";
    setDraft({ ...original, state: action === "save" ? "saving" : "refreshing" });

    inFlight.current = (async () => {
      try {
        if (action === "save") {
          await execute({ type: "AddRecord", ...path, id: original.id, name: original.name });
          acknowledged = true;
        }
        setTable(await query({ type: "OpenTable", ...path }));
        closeDraft(restoreFocus);
        return true;
      } catch (error) {
        if (error instanceof RequestError && error.status === 404) onUnavailable();
        else {
          const state = acknowledged ? "refresh-failed" : action === "dismiss" ? "dismiss-failed" : "failed";
          setDraft({ ...original, state });
        }
        return false;
      } finally {
        inFlight.current = undefined;
      }
    })();
    return inFlight.current;
  }

  function save(restoreFocus: boolean, explicit = false) {
    if (!draft?.name.trim() || composing.current) return undefined;
    if (draft.state === "refresh-failed") return finish("refresh", restoreFocus);
    if (!publication.current || (draft.confirmSave && !explicit)) return undefined;
    return finish("save", restoreFocus);
  }

  function dismiss() {
    if (inFlight.current || !draft) return;
    if (draft.state === "ready") closeDraft(true);
    else void finish("dismiss", true);
  }

  useImperativeHandle(ref, () => ({
    saveBeforeLeaving() {
      if (inFlight.current) return inFlight.current;
      if (!draft?.name.trim()) return undefined;
      if (draft.state === "ready") return save(false) ?? Promise.resolve(false);
      return Promise.resolve(false);
    },
  }));

  const problem = draft?.state === "failed" ? "Couldn’t save the record."
    : draft?.state === "refresh-failed" ? "Record saved. Couldn’t refresh the Table."
    : draft?.state === "dismiss-failed" ? "Couldn’t refresh the Table before closing the draft."
    : undefined;
  const needsConfirmation = draft?.state === "ready" && draft.confirmSave;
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
                  <input autoFocus aria-label="Record name" aria-describedby={problem || needsConfirmation ? "save-status" : undefined}
                    placeholder="Enter a name" value={draft.name} readOnly={draft.state !== "ready" || checkingPublication}
                    onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                    onCompositionStart={() => { composing.current = true; }}
                    onCompositionEnd={() => { composing.current = false; }}
                    onBlur={() => { if (draft.state === "ready" && document.hasFocus()) void save(false); }}
                    onKeyDown={(event) => {
                      if (event.nativeEvent.isComposing || composing.current) return;
                      if (event.key === "Enter") {
                        event.preventDefault();
                        void save(true, true);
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
          {needsConfirmation && <div className="save-message">
            <span role="status" id="save-status">Review the publication status before saving this record.</span>
            <div className="save-actions">
              <button className="secondary-button" onClick={dismiss}>Cancel</button>
              <button className="primary-button" disabled={checkingPublication || !draft.name.trim()}
                onClick={() => void save(true, true)}>Save record</button>
            </div>
          </div>}
          {problem && <div className="save-message failed">
            <span role="alert" id="save-status">{problem}</span>
            <div className="save-actions">
              <button className="secondary-button" onClick={dismiss}>Cancel</button>
              <button className="primary-button" disabled={checkingPublication && draft?.state !== "refresh-failed"}
                onClick={() => void save(true, true)}>
                {draft?.state === "refresh-failed" ? "Retry refresh" : "Retry save"}
              </button>
            </div>
          </div>}
        </div>
        <footer className="grid-footer" aria-live="polite">{count} {count === 1 ? "record" : "records"}</footer>
      </main>
    </>
  );
}
