import { useEffect, useState, type MouseEvent } from "react";
import type { Command, DatabasePath, PublishView, PublishViewResult, Query, ReadModel, TablePath } from "@cells/application";

export class RequestError extends Error {
  constructor(readonly status: number) {
    super("Cells request failed");
  }
}

async function request<Result>(endpoint: string, body: Command | PublishView | Query, signal?: AbortSignal): Promise<Result> {
  const response = await fetch("/api/" + endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) throw new RequestError(response.status);
  return response.json() as Promise<Result>;
}

export const execute = (command: Command) => request<{ id: string }>("execute", command);
export const publishView = (command: PublishView) => request<PublishViewResult>("execute", command);
export const query = <Q extends Query>(input: Q, signal?: AbortSignal) =>
  request<Extract<ReadModel, { type: Q["type"] }>>("query", input, signal);

export const homeHref = (id: string) => `/organizations/${id}`;
export const databaseHref = ({ organizationId, databaseId }: DatabasePath) =>
  `${homeHref(organizationId)}/databases/${databaseId}`;
export const tableHref = ({ tableId, ...database }: TablePath) => `${databaseHref(database)}/tables/${tableId}`;

type Load<T> = { state: "loading" } | { state: "loaded"; data: T } | { state: "failed"; error: unknown };

export function useLoad<T>(read: (signal: AbortSignal) => Promise<T>, revision = 0): Load<T> {
  const [snapshot, setSnapshot] = useState<{ revision: number; result: Load<T> }>({
    revision, result: { state: "loading" },
  });
  useEffect(() => {
    const controller = new AbortController();
    read(controller.signal).then(
      (data) => { if (!controller.signal.aborted) setSnapshot({ revision, result: { state: "loaded", data } }); },
      (error: unknown) => { if (!controller.signal.aborted) setSnapshot({ revision, result: { state: "failed", error } }); },
    );
    return () => controller.abort();
  }, [read, revision]);
  return snapshot.revision === revision ? snapshot.result : { state: "loading" };
}

export function applicationLink(event: MouseEvent): HTMLAnchorElement | undefined {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target instanceof Element ? event.target.closest("a") : null;
  if (link && link.origin === location.origin && !link.target && !link.hasAttribute("download")) return link;
}
