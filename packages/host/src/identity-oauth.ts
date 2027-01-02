import {
  AtprotoWebDidDocumentResolver, CompositeDidDocumentResolver, CompositeHandleResolver, LocalActorResolver,
  PlcDidDocumentResolver, WellKnownHandleResolver, XrpcHandleResolver, type ActorResolver,
} from "@atcute/identity-resolver";
import { NodeDnsHandleResolver } from "@atcute/identity-resolver-node";
import { isHandle, type Handle } from "@atcute/lexicons/syntax";
import { buildPublicClientMetadata, MemoryStore, OAuthClient, type StoredSession, type StoredState } from "@atcute/oauth-node-client";
import { createSafeFetch } from "@atproto-labs/fetch-node";
import { Unavailable } from "@cells/application";
import { withProof } from "./personal-proof.js";
import { audience, approveMethod, provisionMethod } from "./provision.js";
import type { ExistingOAuth } from "./identity.js";
import { localDidDirectory, localPdsIssuer } from "./local.js";

// The DID includes an escaped port. Preserve its percent sign when nesting it in a scope.
const target = new URLSearchParams({ aud: audience });
export const creationScope = `atproto rpc:${provisionMethod}?${target} rpc:${approveMethod}?${target}`;

function externalIdentity() {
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
  return { resolver, fetch, dispose: () => safeFetch.destroy() };
}

function localIdentity() {
  const fetch: typeof globalThis.fetch = (input, init) => {
    const request = new Request(input, { ...init, redirect: "error" });
    const url = new URL(request.url);
    if (url.origin !== localPdsIssuer) throw new Unavailable();
    return globalThis.fetch(request);
  };
  const resolver = new LocalActorResolver({
    handleResolver: new XrpcHandleResolver({ serviceUrl: localPdsIssuer, fetch }),
    // This listener only serves documents from the local PLC.
    didDocumentResolver: new PlcDidDocumentResolver({
      apiUrl: localDidDirectory, fetch: (input, init) => globalThis.fetch(input, { ...init, redirect: "error" }),
    }),
  });
  return { resolver, fetch };
}

type GroupAction = "creation" | "publication";

function clientMetadata(redirect: string, group?: GroupAction) {
  const { origin, protocol } = new URL(redirect);
  const scope = group === "publication" ? `atproto rpc:${approveMethod}?${target}` : group ? creationScope : "atproto";
  const metadata = { redirect_uris: [redirect], scope };
  if (protocol !== "https:") return metadata;
  return { ...metadata, client_id: `${origin}/oauth/${group ?? "identity"}.json`, client_name: "Cells", client_uri: origin };
}

// Each grant advertises exactly the callback and scope the client will request.
export function oauthDocuments(origin: string) {
  const documents = new Map<string, string>();
  if (origin.startsWith("https:")) {
    for (const group of [undefined, "creation", "publication"] as const) {
      const redirect = origin + (group ? "/api/group/callback" : "/api/identity/callback");
      const metadata = buildPublicClientMetadata(clientMetadata(redirect, group));
      if (!metadata.client_id) throw new Error("Missing OAuth client ID");
      documents.set(new URL(metadata.client_id).pathname, JSON.stringify(metadata));
    }
  }
  return documents;
}

function provider(redirect: string, group: GroupAction | undefined, local: boolean) {
  const { resolver, fetch, dispose } = local ? { ...localIdentity(), dispose: undefined } : externalIdentity();
  const actorResolver: ActorResolver = {
    async resolve(identifier, options) {
      const actor = await resolver.resolve(identifier, options);
      if (actor.handle === "handle.invalid") throw new Unavailable();
      if (local && (!actor.handle.endsWith(".test") || actor.pds !== localPdsIssuer + "/")) throw new Unavailable();
      return actor;
    },
  };
  const states = new MemoryStore<string, StoredState>({ ttl: 10 * 60 * 1000, ttlAutopurge: true });
  const sessions = new MemoryStore<string, StoredSession>({ ttl: 600_000, ttlAutopurge: true });
  const client = new OAuthClient({
    metadata: clientMetadata(redirect, group),
    fetch,
    actorResolver,
    allowHttp: local,
    stores: {
      states,
      // Ordinary sign-in retains no provider session. Each creation uses a disposable client.
      sessions: group ? sessions : { get() { return undefined; }, set() {}, delete() {}, clear() {} },
    },
  });
  const oauth = {
    async start(handle: Handle) {
      const { url, stateId } = await client.authorize({
        target: { type: "account", identifier: handle },
        signal: AbortSignal.timeout(10_000),
      });
      const state = states.get(stateId);
      if (!state?.sub || (local ? state.issuer !== localPdsIssuer || url.origin !== localPdsIssuer : url.protocol !== "https:")) {
        throw new Unavailable();
      }
      return { url, state: stateId, issuer: state.issuer, did: state.sub };
    },
    async complete(params: URLSearchParams) {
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
      await dispose?.();
    },
  };
}

export function createExistingOAuth(redirect: string, { group }: { group?: GroupAction } = {}) {
  const local = provider(redirect, group, true);
  const remote = provider(redirect, group, false);
  const oauth: ExistingOAuth = {
    async start(handle) {
      const normalized = handle.toLowerCase();
      if (!isHandle(normalized)) throw new Unavailable();
      const selected = normalized.endsWith(".test") ? local : remote;
      return selected.oauth.start(normalized);
    },
    async complete(params) {
      const selected = params.get("iss") === localPdsIssuer ? local : remote;
      return selected.oauth.complete(params);
    },
  };
  return {
    oauth,
    async [Symbol.asyncDispose]() {
      await local[Symbol.asyncDispose]();
      await remote[Symbol.asyncDispose]();
    },
  };
}
