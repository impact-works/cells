import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { isUnavailable } from "./client.js";

export function useDialog(close: (failed: boolean) => void, onUnavailable?: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  const inFlight = useRef(false);
  const [state, setState] = useState<"ready" | "pending" | "failed" | "stale">("ready");
  useEffect(() => ref.current?.showModal(), []);

  async function submit(run: () => Promise<void | "stale">) {
    if (inFlight.current) return;
    inFlight.current = true;
    setState("pending");
    try {
      if (await run() === "stale") setState("stale");
    } catch (error) {
      if (isUnavailable(error) && onUnavailable) onUnavailable();
      else setState("failed");
    } finally {
      inFlight.current = false;
    }
  }

  function dismiss() {
    if (!inFlight.current) close(state === "failed");
  }

  const dialog = {
    ref,
    onCancel(event: SyntheticEvent) {
      event.preventDefault();
      dismiss();
    },
    // Repeated Escape can close a native dialog while a request is pending.
    onClose() {
      if (inFlight.current || state !== "ready") ref.current?.showModal();
      else close(false);
    },
  };
  return { dialog, state, submit, dismiss };
}
