import { useRef, useState } from "react";
import { request } from "./client.js";
import { useDialog } from "./useDialog.js";
import type { Command } from "@cells/application";

type Props = {
  entity: "Organization" | "Database" | "Table";
  command(id: string, name: string): Command;
  close(refresh: boolean): void;
  created(id: string): void;
  onUnavailable?(): void;
};

export function CreateDialog({ entity, command, close, created, onUnavailable }: Props) {
  const [name, setName] = useState("");
  const { dialog, state, submit, dismiss } = useDialog(close, onUnavailable);
  const intent = useRef<Command | undefined>(undefined);

  async function create() {
    const original = intent.current ??= command(crypto.randomUUID(), name);
    const result = await request<{ id: string } | { authorize: string }>("execute", original);
    if ("authorize" in result) location.assign(result.authorize);
    else created(result.id);
  }

  return (
    <dialog {...dialog} className="create-dialog" aria-labelledby="creation-title">
      <form onSubmit={(event) => { event.preventDefault(); if (name.trim()) void submit(create); }}>
        <h2 id="creation-title">Create {entity}</h2>
        <label htmlFor="creation-name">Name</label>
        <input id="creation-name" autoFocus value={name} readOnly={state !== "ready"} required
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (state !== "ready" || event.nativeEvent.isComposing)) event.preventDefault();
          }} />
        {state === "failed" && <p role="alert" className="error">{entity === "Organization" ? "Couldn’t finish setting up the Organization." : `Couldn’t create the ${entity}. Try again.`}</p>}
        <div className="dialog-actions">
          <button type="button" className="secondary-button" disabled={state === "pending"} onClick={dismiss}>Cancel</button>
          <button type="submit" className="primary-button" disabled={state === "pending" || !name.trim()}>
            {state === "pending" ? "Creating…" : state === "failed" ? "Retry" : "Create"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
