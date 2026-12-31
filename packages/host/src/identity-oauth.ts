import {
  AtprotoWebDidDocumentResolver, CompositeDidDocumentResolver, CompositeHandleResolver, LocalActorResolver,
  PlcDidDocumentResolver, WellKnownHandleResolver, type ActorResolver,
} from "@atcute/identity-resolver";
import { NodeDnsHandleResolver } from "@atcute/identity-resolver-node";
import { isHandle } from "@atcute/lexicons/syntax";
import { MemoryStore, OAuthClient, type StoredSession, type StoredState } from "@atcute/oauth-node-client";
import { createSafeFetch } from "@atproto-labs/fetch-node";
import { Unavailable } from "@cells/application";
import { withProof } from "./personal-proof.js";
import { audience, approveMethod, provisionMethod } from "./provision.js";
import type { ExistingOAuth } from "./identity.js";

// The DID includes an escaped port. Preserve its percent sign when nesting it in a scope.
const target = new URLSearchParams({ aud: audience });
export const creationScope = `atproto rpc:${provisionMethod}?${target} rpc:${approveMethod}?${target}`;

export function createExistingOAuth(redirect: `http://127.0.0.1:${string}`, group?: "creation" | "publication") {
  const safeFetch = createSafeFetch();
  // The OAuth client supplies a Request with no separate redirect option.
  const fetch: typeof globalThis.fetch = (input, init) => safeFetch(input, { redirect: "manual", ...init });
  const resolver = new LocalActorResolver({
    handleResolver: new CompositeHandleResolver({
      methods: { dns: new NodeDnsHandleResolver(), http: new WellKnownHandleResolver({ fetch }) },
    }),
    didDocumentResolver: new CompositeDidDocumentResolver({
      methods: { plc: new PlcDidDocumentResolver({ fetch }), web: new AtprotoWebDidDocumentResolver({ fetch }) },
    }),
  });
  const actorResolver: ActorResolver = {
    async resolve(identifier, options) {
      const actor = await resolver.resolve(identifier, options);
      if (actor.handle === "handle.invalid") throw new Unavailable();
      return actor;
    },
  };
  const states = new MemoryStore<string, StoredState>({ ttl: 10 * 60 * 1000, ttlAutopurge: true });
  const sessions = new MemoryStore<string, StoredSession>({ ttl: 600_000, ttlAutopurge: true });
  const scope = group === "publication" ? `atproto rpc:${approveMethod}?${target}` : group ? creationScope : "atproto";
  const client = new OAuthClient({
    metadata: { redirect_uris: [redirect], scope },
    fetch,
    actorResolver,
    stores: {
      states,
      // Ordinary sign-in retains no provider session. Each creation uses a disposable client.
      sessions: group ? sessions : { get() { return undefined; }, set() {}, delete() {}, clear() {} },
    },
  });
  const oauth: ExistingOAuth = {
    async start(handle) {
      if (handle !== undefined && !isHandle(handle)) throw new Unavailable();
      const { url, stateId } = await client.authorize({
        target: handle ? { type: "account", identifier: handle } : { type: "pds", serviceUrl: "https://bsky.social" },
        signal: AbortSignal.timeout(10_000),
      });
      const state = states.get(stateId);
      if (!state || url.protocol !== "https:") throw new Unavailable();
      return { url, state: stateId, issuer: state.issuer, did: state.sub };
    },
    async complete(params) {
      const signal = AbortSignal.timeout(10_000);
      // The host checks the browser's state and issuer before invoking the SDK.
      const { session } = await client.callback(params, { signal });
      const { did, handle } = await actorResolver.resolve(session.did, { signal });
      if (did !== session.did) throw new Unavailable();
      if (!group) return { did, handle };
      return withProof({ did, handle }, async lxm => {
        const response = await session.handle("/xrpc/com.atproto.server.getServiceAuth?" +
          new URLSearchParams({ aud: audience, lxm }), { signal: AbortSignal.timeout(10_000), redirect: "error" });
        const data = await response.json();
        if (!response.ok || typeof data?.token !== "string" || !data.token) throw new Unavailable();
        return data.token;
      });
    },
  };
  return {
    oauth,
    async [Symbol.asyncDispose]() {
      client.dispose();
      states.clear();
      sessions.clear();
      await safeFetch.destroy();
    },
  };
}
