import { useEffect, useRef, useState } from "react";
import { execute, RequestError } from "./client.js";
import type { Command } from "@cells/application";

type Props = {
  entity: "Organization" | "Database" | "Table";
  command(id: string, name: string): Command;
  close(refresh: boolean): void;
  created(id: string): void;
  onUnavailable?(): void;
};

export function CreateDialog({ entity, command, close, created, onUnavailable }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  const [state, setState] = useState<"ready" | "pending" | "failed">("ready");
  const intent = useRef<Command | undefined>(undefined);
  const pending = useRef(false);

  useEffect(() => dialog.current?.showModal(), []);

  async function submit() {
    if (pending.current || !name.trim()) return;
    const original = intent.current ??= command(crypto.randomUUID(), name);
    pending.current = true;
    setState("pending");
    try {
      const { id } = await execute(original);
      created(id);
    } catch (error) {
      if (error instanceof RequestError && error.status === 404 && onUnavailable) onUnavailable();
      else setState("failed");
    } finally {
      pending.current = false;
    }
  }

  return (
    <dialog ref={dialog} className="create-dialog" aria-labelledby="creation-title" onCancel={(event) => {
      event.preventDefault();
      if (!pending.current) close(state === "failed");
    }} onClose={() => {
      if (pending.current || state === "failed") dialog.current?.showModal();
      else close(false);
    }}>
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <h2 id="creation-title">Create {entity}</h2>
        <label htmlFor="creation-name">Name</label>
        <input id="creation-name" autoFocus value={name} readOnly={state !== "ready"} required
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (state !== "ready" || event.nativeEvent.isComposing)) event.preventDefault();
          }} />
        {state === "failed" && <p role="alert" className="error">Couldn’t create the {entity}. Try again.</p>}
        <div className="dialog-actions">
          <button type="button" className="secondary-button" disabled={state === "pending"} onClick={() => close(state === "failed")}>Cancel</button>
          <button type="submit" className="primary-button" disabled={state === "pending" || !name.trim()}>
            {state === "pending" ? "Creating…" : state === "failed" ? "Retry" : "Create"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
