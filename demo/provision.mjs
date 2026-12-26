import { randomBytes } from "node:crypto";
import { exportJWK, generateKeyPair } from "jose";
import { groupHostProof, tokenHash } from "./group-host-oauth.ts";

const pds = "http://127.0.0.1:2583";
const collection = "test.nclt.event";
const spaceType = "test.nclt.private";
const skey = "cells";
const redirectUri = "http://127.0.0.1/callback";

function post(url, body, authorization) {
  return new Request(url, { method: "POST", signal: AbortSignal.timeout(10_000), body,
    headers: body instanceof URLSearchParams ? {} : {
      "Content-Type": "application/json", ...(authorization && { Authorization: authorization }),
    }, redirect: "error" });
}

async function expectJson(response, status, operation) {
  const result = await response.json().catch(() => undefined);
  if (response.status !== status || !result) {
    const error = typeof result?.error === "string" && /^[a-zA-Z0-9_]{1,64}$/.test(result.error) ? ` ${result.error}` : "";
    throw new Error(`Group Host fixture: ${operation} failed (${response.status}${error})`);
  }
  return result;
}

async function authorize(origin, memberCall, repo, member, scope) {
  const keys = await generateKeyPair("ES256", { extractable: true });
  const key = await exportJWK(keys.privateKey);
  const prove = groupHostProof(keys.privateKey, await exportJWK(keys.publicKey));
  const clientId = `http://localhost/?${new URLSearchParams({ redirect_uri: redirectUri, scope })}`;
  const verifier = randomBytes(32).toString("base64url");
  const state = randomBytes(32).toString("base64url");
  const form = (path, values) => prove(post(new URL(path, origin), new URLSearchParams({ client_id: clientId, ...values })));
  const pushed = await expectJson(await form("/oauth/par", {
    response_type: "code", code_challenge: tokenHash(verifier), code_challenge_method: "S256",
    state, login_hint: repo,
  }), 201, "OAuth pushed request");
  const { redirectUrl } = await memberCall("org.atgrp.internal.approveAuthorization", {
    requestUri: pushed.request_uri, group: repo,
  });
  const returned = new URL(redirectUrl);
  const code = returned.searchParams.get("code");
  if (returned.origin + returned.pathname !== redirectUri || returned.searchParams.get("state") !== state
      || returned.searchParams.get("iss") !== origin || !code) throw new Error("Unexpected Group Host OAuth redirect");
  const tokens = await expectJson(await form("/oauth/token", {
    grant_type: "authorization_code", code, redirect_uri: redirectUri, code_verifier: verifier,
  }), 200, "OAuth code exchange");
  if (tokens.sub !== repo || tokens.member !== member || tokens.token_type !== "DPoP"
      || typeof tokens.access_token !== "string" || typeof tokens.refresh_token !== "string") {
    throw new Error("Group Host approved an unexpected session");
  }
  return { key, prove, clientId, tokens };
}

async function provision(origin) {
  const { did: member, accessJwt } = await expectJson(await fetch(post(
    new URL("/xrpc/com.atproto.server.createAccount", pds),
    JSON.stringify({ handle: "matt.test", email: "matt@example.test", password: randomBytes(24).toString("hex") }),
  )), 200, "Create Matt on the local PDS");
  const audience = `did:web:localhost%3A${new URL(origin).port}`;
  async function memberCall(nsid, body) {
    const url = new URL("/xrpc/com.atproto.server.getServiceAuth", pds);
    url.search = new URLSearchParams({ aud: audience, lxm: nsid });
    const { token } = await expectJson(await fetch(url, {
      headers: { Authorization: `Bearer ${accessJwt}` }, redirect: "error", signal: AbortSignal.timeout(10_000),
    }), 200, "PDS proof for " + nsid);
    return expectJson(await fetch(post(new URL(`/xrpc/${nsid}`, origin), JSON.stringify(body), `Bearer ${token}`)), 200, nsid);
  }
  const { did: repo } = await memberCall("org.atgrp.internal.createGroup", {
    handle: "nclt.test", displayName: "NCLT", metaPublicRead: false, joinPolicy: "invite",
  });
  const bootstrap = await authorize(origin, memberCall, repo, member, `atproto space:${spaceType}?manage=create`);
  const privateAccess = `space:${spaceType}?skey=${skey}&collection=${collection}&action=read&action=create`;
  const setup = await bootstrap.prove(post(new URL("/xrpc/com.atproto.space.createSpace", origin), JSON.stringify({
    spaceType, skey, policy: { $type: "org.atgrp.policy", publicRead: false, unlisted: true,
      grants: [{ role: "admin", read: true, permissions: [privateAccess] }],
    },
  })), bootstrap.tokens.access_token);
  const { space } = await expectJson(setup, 200, "restricted Space creation");
  const revoke = await bootstrap.prove(post(new URL("/oauth/revoke", origin), new URLSearchParams({
    client_id: bootstrap.clientId, token: bootstrap.tokens.refresh_token,
  })));
  if (!revoke.ok) throw new Error(`Group Host fixture bootstrap grant revocation failed (${revoke.status})`);

  const scope = `atproto ${privateAccess}&authority=self repo:com.atproto.lexicon.schema?action=create repo:test.nclt.room?action=create&action=update`;
  const app = await authorize(origin, memberCall, repo, member, scope);
  return {
    origin, repo, space, collection, member, scope: app.tokens.scope, clientId: app.clientId,
    key: app.key, refreshToken: app.tokens.refresh_token,
  };
}

// Invoked only by compose exec with stdout captured in the native launcher.
const port = Number(process.argv[2]);
const config = await provision(new URL(`http://127.0.0.1:${port}`).origin);
process.stdout.write(JSON.stringify(config));
