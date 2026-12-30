import { useCallback, useImperativeHandle, useRef, useState, type KeyboardEvent, type Ref } from "react";
import type { TablePath, TableView } from "@cells/application";
import { PublicationControl } from "./PublicationControl.js";
import { execute, isUnavailable, query } from "./client.js";

type Cell = { recordId: string; fieldId: string };
type Change = { kind: "add" } | ({ kind: "edit"; original: string; value: string } & Cell);
type Draft = Change & {
  id: string;
  state: "ready" | "saving" | "refreshing" | "failed" | "refresh-failed" | "dismiss-failed";
};

export type GridHandle = { saveBeforeLeaving(): Promise<boolean> | undefined };

type Props = {
  ref: Ref<GridHandle>;
  path: TablePath;
  initialTable: TableView;
  onUnavailable(): void;
};

function editDraft(cell: Cell, original: string, value = original): Draft {
  return { kind: "edit", ...cell, id: crypto.randomUUID(), original, value, state: "ready" };
}

function recoveryFor(draft: Draft) {
  const adding = draft.kind === "add";
  const retryWrite = adding ? "Retry add" : "Retry save";
  switch (draft.state) {
    case "failed":
      return { message: adding ? "Couldn’t add the record." : "Couldn’t save the Name.", retryLabel: retryWrite };
    case "refresh-failed":
      return {
        message: adding ? "Record added. Couldn’t refresh the Table." : "Name saved. Couldn’t refresh the Table.",
        retryLabel: "Retry refresh",
      };
    case "dismiss-failed":
      return { message: "Couldn’t refresh the Table before closing the draft.", retryLabel: retryWrite };
  }
}

export function Grid({ ref, path, initialTable, onUnavailable }: Props) {
  const [table, setTable] = useState(initialTable);
  const [draft, setDraft] = useState<Draft>();
  const inFlight = useRef<Promise<boolean> | undefined>(undefined);
  const composing = useRef(false);
  const grid = useRef<HTMLTableElement>(null);
  const add = useRef<HTMLButtonElement>(null);
  const activateEditor = useCallback((editor: HTMLTextAreaElement | null) => {
    if (!editor) return;
    editor.focus();
    editor.setSelectionRange(editor.value.length, editor.value.length);
  }, []);
  const primaryFieldId = table.fields[0]?.id;

  function focusAfterRender(cell: Cell | "add", before = document.activeElement) {
    requestAnimationFrame(() => {
      if (document.activeElement !== before && document.activeElement !== document.body) return;
      if (cell === "add") add.current?.focus();
      else grid.current?.querySelector<HTMLTableCellElement>(
        `tr[data-record-id="${cell.recordId}"] td[data-field-id="${cell.fieldId}"]`,
      )?.focus();
    });
  }

  function closeDraft(target?: Cell | "add", before?: Element | null) {
    composing.current = false;
    setDraft(undefined);
    if (target) focusAfterRender(target, before);
  }

  async function finish(original: Draft, action: "save" | "dismiss", focus?: Cell | "add") {
    const before = document.activeElement;
    let acknowledged = original.state === "refresh-failed";
    const write = action === "save" && !acknowledged;
    setDraft({ ...original, state: write ? "saving" : "refreshing" });
    try {
      if (write) {
        if (original.kind === "add") {
          await execute({ type: "AddRecord", ...path, id: original.id, name: "" });
        } else {
          const { id, recordId, fieldId, value } = original;
          await execute({ type: "EditCell", ...path, id, recordId, fieldId, value });
        }
        acknowledged = true;
      }
      const refreshed = await query({ type: "OpenTable", ...path });
      setTable(refreshed);
      if (original.kind === "add" && action === "save" && primaryFieldId) {
        const value = refreshed.records.find(({ id }) => id === original.id)?.values[primaryFieldId];
        if (value !== undefined) {
          setDraft(editDraft({ recordId: original.id, fieldId: primaryFieldId }, value));
          return true;
        }
      }
      closeDraft(focus, before);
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

  const recovery = draft && recoveryFor(draft);
  const unchanged = draft?.kind === "edit" && draft.state === "ready" && draft.value === draft.original;

  function save(focus?: Cell | "add") {
    if (inFlight.current || !draft || composing.current) return inFlight.current;
    if (unchanged) {
      closeDraft(focus);
      return Promise.resolve(true);
    }
    return inFlight.current = finish(draft, "save", focus);
  }

  function dismiss() {
    if (inFlight.current || !draft) return;
    const focus = draft.kind === "edit" ? draft : "add";
    if (draft.state === "ready") closeDraft(focus);
    else inFlight.current = finish(draft, "dismiss", focus);
  }

  useImperativeHandle(ref, () => ({
    saveBeforeLeaving() {
      if (inFlight.current) return inFlight.current;
      if (!draft || unchanged) return undefined;
      if (draft.state === "ready") return save() ?? Promise.resolve(false);
      return Promise.resolve(false);
    },
  }));

  function beginEdit(cell: Cell, original: string, value = original) {
    if (draft || inFlight.current) return;
    setDraft(editDraft(cell, original, value));
  }

  function handleCellKey(event: KeyboardEvent<HTMLTableCellElement>, cell: Cell, value: string) {
    if (draft || inFlight.current || event.nativeEvent.isComposing) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "Delete" && value !== "") {
      event.preventDefault();
      inFlight.current = finish(editDraft(cell, value, ""), "save", cell);
    } else if (event.key === "Enter" || [...event.key].length === 1) {
      event.preventDefault();
      beginEdit(cell, value, event.key === "Enter" ? value : event.key);
    }
  }

  function handleEditorKey(event: KeyboardEvent<HTMLTextAreaElement>, cell: Cell, index: number) {
    if (event.nativeEvent.isComposing || composing.current) return;
    if (event.key === "Enter") {
      event.preventDefault();
      const recordId = table.records[index + 1]?.id ?? cell.recordId;
      void save({ recordId, fieldId: cell.fieldId });
    } else if (event.key === "Escape") {
      event.preventDefault();
      dismiss();
    }
  }

  const count = table.records.length;
  return (
    <>
      <div className="grid-toolbar">
        <span className="grid-icon" aria-hidden="true" />
        <span className="grid-label">Grid view</span>
        <PublicationControl path={path} disabled={!!draft} onUnavailable={onUnavailable} />
      </div>
      <main className="grid-canvas">
        <div className="grid-scroll">
          <table ref={grid} aria-label="Grid view" className="records">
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
              {table.records.map(({ id: recordId, values }, index) => (
                <tr key={recordId} data-record-id={recordId}>
                  <th scope="row" className="row-number">{index + 1}</th>
                  {table.fields.map(({ id: fieldId }) => {
                    const cell = { recordId, fieldId };
                    const value = values[fieldId] ?? "";
                    const editable = fieldId === primaryFieldId;
                    const editing = draft?.kind === "edit" && draft.recordId === recordId && draft.fieldId === fieldId;
                    return <td key={fieldId} data-field-id={fieldId} tabIndex={editing ? -1 : 0}
                      className={editing ? "draft-cell" : undefined}
                      onDoubleClick={() => { if (editable) beginEdit(cell, value); }}
                      onKeyDown={editable ? (event) => handleCellKey(event, cell, value) : undefined}>
                      {editing ? <textarea ref={activateEditor} rows={1} wrap="off" aria-label="Record name"
                        aria-describedby={recovery ? "save-status" : undefined}
                        placeholder="Enter a name" value={draft.value} readOnly={draft.state !== "ready"}
                        onChange={(event) => {
                          const value = event.target.value;
                          setDraft((draft) => draft?.kind === "edit" ? { ...draft, value } : draft);
                        }}
                        onCompositionStart={() => { composing.current = true; }}
                        onCompositionEnd={() => { composing.current = false; }}
                        onBlur={() => { if (draft.state === "ready" && document.hasFocus()) void save(); }}
                        onKeyDown={(event) => handleEditorKey(event, cell, index)} /> : value}
                    </td>;
                  })}
                </tr>
              ))}
              <tr className="add-row">
                <td colSpan={table.fields.length + 1}>
                  <button ref={add} disabled={!!draft} onClick={() => {
                    if (inFlight.current || draft) return;
                    inFlight.current = finish({ kind: "add", id: crypto.randomUUID(), state: "ready" }, "save");
                  }}>
                    <span aria-hidden="true">+</span> Add record
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
          {draft?.state === "saving" && <div className="save-message" role="status">Saving…</div>}
          {draft?.state === "refreshing" && <div className="save-message" role="status">Refreshing Table…</div>}
          {draft && recovery && <div className="save-message failed">
            <span role="alert" id="save-status">{recovery.message}</span>
            <div className="save-actions">
              <button className="secondary-button" onClick={dismiss}>Cancel</button>
              <button className="primary-button" autoFocus={draft.kind === "add"}
                onClick={() => void save(draft.kind === "edit" ? draft : "add")}>
                {recovery.retryLabel}
              </button>
            </div>
          </div>}
        </div>
        <footer className="grid-footer" aria-live="polite">{count} {count === 1 ? "record" : "records"}</footer>
      </main>
    </>
  );
}
