import { randomBytes } from "node:crypto";
import { generateKeyPair, exportJWK } from "jose";
import { z } from "zod";
import { groupHostProof, tokenHash } from "./group-host-oauth.js";
import { configSchema, tokenSchema } from "./group-host.js";

export const origin = "http://127.0.0.1:42600";
export const audience = "did:web:localhost%3A42600#atgrp";
export const provisionMethod = "org.atgrp.internal.provisionGroup";
export const approveMethod = "org.atgrp.internal.approveAuthorization";
const spaceType = "social.cells.private";
const collection = "social.cells.event";
const skey = "cells";
const setup = `atproto space:${spaceType}?manage=create`;
const redirect = "http://127.0.0.1/callback";
const permission = `space:${spaceType}?skey=${skey}&collection=${collection}&action=read`;
const write = permission + "&action=create";
export type ServiceProof = (method: typeof provisionMethod | typeof approveMethod) => Promise<string>;
export type Connection = z.infer<typeof configSchema>;

async function result(response: Response, operation: string) {
  const data = await response.json().catch(() => undefined);
  if (!response.ok || !data) throw new Error(`${operation} failed (${response.status})`);
  return data;
}

export function localProof(jwt: string): ServiceProof {
  return async lxm => {
    const url = new URL("http://127.0.0.1:2583/xrpc/com.atproto.server.getServiceAuth");
    url.search = new URLSearchParams({ aud: audience, lxm }).toString();
    const response = await fetch(url, {
      signal: AbortSignal.timeout(10_000), redirect: "error", headers: { Authorization: "Bearer " + jwt },
    });
    return z.string().min(1).parse((await result(response, "PDS proof")).token);
  };
}

function post(path: string, data: object, bearer?: string) {
  const form = data instanceof URLSearchParams;
  return new Request(origin + path, {
    method: "POST", signal: AbortSignal.timeout(15_000), redirect: "error",
    headers: form ? {} : { "Content-Type": "application/json", ...(bearer && { Authorization: "Bearer " + bearer }) },
    body: form ? data : JSON.stringify(data),
  });
}

async function client(scope: string) {
  const clientId = "http://localhost/?" + new URLSearchParams({ redirect_uri: redirect, scope });
  const keys = await generateKeyPair("ES256", { extractable: true });
  const prove = groupHostProof(keys.privateKey, await exportJWK(keys.publicKey));
  const form = (path: string, values: Record<string, string>) =>
    prove(post(path, new URLSearchParams({ client_id: clientId, ...values })));
  return { clientId, prove, form, key: await exportJWK(keys.privateKey) };
}

function checkGrant(value: unknown, repo: string, member: string, scope: string) {
  const tokens = tokenSchema.parse(value);
  if (tokens.sub !== repo || tokens.member !== member || tokens.scope !== scope.replace("authority=self", "authority=" + repo)) {
    throw new Error("Unexpected Group Host grant");
  }
  return tokens;
}

export function historyScope(readOnly: boolean) {
  return `atproto ${readOnly ? permission : write}&authority=self`;
}

export function publicationScope(rows: string) {
  return `atproto repo:com.atproto.lexicon.schema?action=create repo:social.cells.view?action=create repo:${rows}?action=create&action=update`;
}

export async function approve(repo: string, space: string, member: string, proof: ServiceProof, readOnly: boolean, scope = historyScope(readOnly)): Promise<Connection> {
  const { clientId, form, key } = await client(scope);
  const verifier = randomBytes(32).toString("base64url");
  const state = randomBytes(32).toString("base64url");
  const pushed = await result(await form("/oauth/par", {
    response_type: "code", code_challenge: tokenHash(verifier), code_challenge_method: "S256", state, login_hint: repo,
  }), "Group authorization");
  const approval = await result(await fetch(post("/xrpc/" + approveMethod, {
    group: repo, requestUri: pushed.request_uri,
  }, await proof(approveMethod))), "Group approval");
  const url = new URL(approval.redirectUrl);
  const code = url.searchParams.get("code");
  if (url.origin + url.pathname !== redirect || !code || url.searchParams.get("iss") !== origin ||
      url.searchParams.get("state") !== state) throw new Error("Unexpected approval");
  const tokens = checkGrant(await result(await form("/oauth/token", {
    grant_type: "authorization_code", code, redirect_uri: redirect, code_verifier: verifier,
  }), "Group exchange"), repo, member, scope);
  return configSchema.parse({ origin, repo, space, collection, member, scope: tokens.scope, clientId, key, refreshToken: tokens.refresh_token });
}

export async function provision(name: string, member: string, proof: ServiceProof): Promise<Connection> {
  const { clientId, prove, form } = await client(setup);
  const made = await result(await prove(post("/xrpc/" + provisionMethod, {
    clientId, scope: setup, handle: "g" + randomBytes(10).toString("hex") + ".test",
    displayName: name, metaPublicRead: false, joinPolicy: "invite",
  }, await proof(provisionMethod))), "Group creation");
  const repo = z.string().regex(/^did:plc:[a-z2-7]{24}$/).parse(made.did);
  const tokens = tokenSchema.parse(made.session);
  let space: string;
  let revoked: boolean;
  try {
    checkGrant(tokens, repo, member, setup);
    const created = await result(await prove(post("/xrpc/com.atproto.space.createSpace", {
      spaceType, skey, policy: { $type: "org.atgrp.policy", publicRead: false, unlisted: true,
        grants: [{ role: "admin", read: true, permissions: [write] }] },
    }), tokens.access_token), "Space creation");
    space = created.space;
    if (space !== `at:space/${repo}/${spaceType}/${skey}`) throw new Error("Unexpected private Space");
  } finally {
    const ended = await form("/oauth/revoke", { token: tokens.refresh_token });
    await ended.body?.cancel();
    revoked = ended.ok;
  }
  if (!revoked) throw new Error("Could not end setup grant");
  return approve(repo, space, member, proof, false);
}

export async function revokeGrant(grant: Connection) {
  const { importJWK } = await import("jose");
  const { d, ...publicKey } = grant.key;
  const key = await importJWK(grant.key, "ES256");
  if (!(key instanceof CryptoKey)) throw new Error("Expected a proof key");
  const revoke = groupHostProof(key, publicKey);
  const response = await revoke(post("/oauth/revoke", new URLSearchParams({
    client_id: grant.clientId, token: grant.refreshToken,
  })));
  await response.body?.cancel();
  if (!response.ok) throw Error("Could not end unused grant");
}
