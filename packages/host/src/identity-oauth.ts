import { randomUUID } from "node:crypto";
import { NodeOAuthClient, requestLocalLock, type NodeSavedState } from "@atproto/oauth-client-node";
import { Unavailable } from "@cells/application";
import type { ExistingOAuth } from "./identity.js";

export function createExistingOAuth(redirect: `http://127.0.0.1:${string}`) {
  const scope = "atproto";
  const clientId = new URL("http://localhost");
  clientId.searchParams.set("redirect_uri", redirect);
  clientId.searchParams.set("scope", scope);
  const states = new Map<string, { value: NodeSavedState; expiresAt: number }>();
  const client = new NodeOAuthClient({
    clientMetadata: {
      client_id: clientId.href,
      redirect_uris: [redirect],
      scope,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      application_type: "native",
      token_endpoint_auth_method: "none",
      dpop_bound_access_tokens: true,
    },
    responseMode: "query",
    requestLock: requestLocalLock,
    stateStore: {
      async set(key, value) {
        const now = Date.now();
        for (const [state, entry] of states) {
          if (entry.expiresAt <= now) states.delete(state);
        }
        states.set(key, { value, expiresAt: now + 10 * 60 * 1000 });
      },
      async get(key) {
        const entry = states.get(key);
        if (entry && entry.expiresAt > Date.now()) return entry.value;
        states.delete(key);
      },
      async del(key) { states.delete(key); },
    },
    // Cells only needs the verified subject, so there is no provider session to restore.
    sessionStore: { async set() {}, async get() { return undefined; }, async del() {} },
  });
  const oauth: ExistingOAuth = {
    async start(handle) {
      const id = randomUUID();
      const signal = AbortSignal.timeout(10_000);
      const did = handle && (await client.identityResolver.resolve(handle, { signal })).did;
      const url = await client.authorize(did || "https://bsky.social", { scope, state: id, signal });
      if (url.protocol !== "https:") throw new Unavailable();
      // With pushed authorization the redirect URL has a request_uri instead of a state parameter.
      for (const [state, { value }] of states) {
        if (value.appState === id) return { url, state, issuer: value.iss, did: did || undefined };
      }
      throw new Unavailable();
    },
    async complete(params) {
      const { session } = await client.callback(params);
      // The SDK verifies the token's subject against the issuer before it returns a session.
      const { did, handle } = await client.identityResolver.resolve(session.did, { signal: AbortSignal.timeout(10_000) });
      if (did !== session.did || handle === "handle.invalid") throw new Unavailable();
      return { did, handle };
    },
  };
  return { oauth, [Symbol.asyncDispose]: () => client[Symbol.asyncDispose]() };
}
