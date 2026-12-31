import { useEffect, useState, type MouseEvent } from "react";
import type { Command, DatabasePath, PublishView, PublishViewResult, Query, ReadModel, TablePath } from "@cells/application";

export class RequestError extends Error {
  constructor(readonly status: number) {
    super("Cells request failed");
  }
}

export function isUnavailable(error: unknown) {
  return error instanceof RequestError && error.status === 404;
}

// Pin this tab to the Account it displayed even if another tab replaces the cookie.
let displayedAccount: string | undefined;
export const accountChanges = document.querySelector('meta[name="cells-organizations"]') && "BroadcastChannel" in window
  ? new BroadcastChannel("cells-account") : undefined;

export function displayAccount(id?: string) { displayedAccount = id; }

export async function request<Result>(endpoint: string, body?: object, signal?: AbortSignal): Promise<Result> {
  const anonymous = endpoint === "public-view";
  const response = await fetch("/api/" + endpoint, {
    credentials: anonymous ? "omit" : "same-origin",
    ...(body && { method: "POST", headers: { "Content-Type": "application/json",
      ...(!anonymous && displayedAccount && { "X-Cells-Account": displayedAccount }) }, body: JSON.stringify(body) }),
    signal,
  });
  if (!response.ok) throw new RequestError(response.status);
  const result = await response.json();
  if (endpoint === "join/accept" || endpoint === "session/sign-in" || endpoint === "session/sign-out" ||
      (endpoint === "identity/confirm" && result.signedIn)) accountChanges?.postMessage("changed");
  return result as Result;
}

export const execute = (command: Command) => request<{ id: string }>("execute", command);
export const publishView = (command: PublishView) => request<PublishViewResult | { authorize: string }>("execute", command);
export const query = <Q extends Query>(input: Q, signal?: AbortSignal) =>
  request<Extract<ReadModel, { type: Q["type"] }>>("query", input, signal);

export function publicationStatus(path: TablePath, signal: AbortSignal) {
  return query({ type: "GetPublicationStatus", ...path }, AbortSignal.any([signal, AbortSignal.timeout(10_000)]));
}

export const homeHref = (id: string) => `/organizations/${id}`;
export const databaseHref = ({ organizationId, databaseId }: DatabasePath) =>
  `${homeHref(organizationId)}/databases/${databaseId}`;
export const tableHref = ({ tableId, ...database }: TablePath) => `${databaseHref(database)}/tables/${tableId}`;

type Load<T> = { state: "loading" } | { state: "loaded"; data: T } | { state: "failed"; error: unknown };

// Each route mounts a fresh screen. A reload clears its data before reading again.
export function useLoad<T>(read: (signal: AbortSignal) => Promise<T>) {
  const [load, setLoad] = useState<Load<T>>({ state: "loading" });
  useEffect(() => {
    if (load.state !== "loading") return;
    const controller = new AbortController();
    read(controller.signal).then(
      (data) => { if (!controller.signal.aborted) setLoad({ state: "loaded", data }); },
      (error: unknown) => { if (!controller.signal.aborted) setLoad({ state: "failed", error }); },
    );
    return () => controller.abort();
  }, [read, load.state]);
  return { load, reload: () => setLoad({ state: "loading" }) };
}

export function applicationLink(event: MouseEvent): HTMLAnchorElement | undefined {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target instanceof Element ? event.target.closest("a") : null;
  if (link && link.origin === location.origin && !link.target && !link.hasAttribute("download")) return link;
}
