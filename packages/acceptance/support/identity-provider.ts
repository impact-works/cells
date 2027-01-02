import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Unavailable } from "@cells/application";
import type { ExistingOAuth } from "@cells/host";

export function fictionalOAuth(origin: () => string, ...people: { handle: string; did: string }[]): ExistingOAuth {
  const issuer = "https://provider.example.test";
  const pending = new Map<string, { handle: string; did: string }>();
  return {
    async start(handle) {
      const person = people.find(person => person.handle === handle);
      if (!person) throw new Unavailable();
      const state = randomUUID();
      pending.set(state, person);
      // Simulate a provider that has already signed the user in and obtained consent.
      const url = new URL("/api/identity/callback", origin());
      url.search = new URLSearchParams({ state, iss: issuer, code: "fictional-code" }).toString();
      return { url, state, issuer, did: person.did };
    },
    async complete(params) {
      const state = params.get("state") ?? "";
      const person = pending.get(state);
      if (!person || params.get("code") !== "fictional-code") throw new Unavailable();
      pending.delete(state);
      return person;
    },
  };
}

export function browserSession(origin: () => string) {
  const cookies = new Map<string, string>();
  const cookie = () => [...cookies.values()].join("; ");
  async function send(path: string, body: object, accountId?: string) {
    const response = await fetch(origin() + path, {
      headers: { Origin: origin(), Cookie: cookie(), "Content-Type": "application/json", ...(accountId && { "X-Cells-Account": accountId }) },
      method: "POST", body: JSON.stringify(body),
    });
    for (const header of response.headers.getSetCookie()) {
      const pair = header.split(";")[0]!;
      cookies.set(pair.split("=")[0]!, pair);
    }
    return response;
  }
  async function post(path: string, body: object, accountId?: string) {
    const response = await send(path, body, accountId);
    assert.equal(response.status, 200, path);
    return response.json();
  }
  async function reviewIdentity(input: object) {
    const { location } = await post("/api/identity/start", input);
    const callback = await fetch(location, { redirect: "manual", headers: { Cookie: cookie() } });
    assert.equal(callback.status, 303);
    assert.equal(callback.headers.get("Location"), "/identity");
    return post("/api/identity/review", {});
  }
  return { post, send, reviewIdentity };
}
