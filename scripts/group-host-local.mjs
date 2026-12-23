import { execFile, spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { SignJWT, exportJWK, generateKeyPair } from "jose";
import { groupHostProof, tokenHash } from "../packages/local/src/group-host-oauth.ts";

const version = "0.15.0";
const revision = "538c4f5cf3e0977852679e29f6ca2b3e53e52b13";
const layer = "6d65e929f7dafba09f467d4c72b099323d3b5829f15af37e1a7a1a8de65db1dd";
const registry = "https://ghcr.io/v2/bluesky-social/group-host";
const collection = "test.nclt.event";
const spaceType = "test.nclt.private";
const skey = "cells";
const redirectUri = "http://127.0.0.1/callback";
const run = promisify(execFile);

async function pinnedBinary(directory) {
  const authorization = await fetch("https://ghcr.io/token?service=ghcr.io&scope=repository:bluesky-social/group-host:pull",
    { signal: AbortSignal.timeout(20_000) });
  if (!authorization.ok) throw new Error(`Group Host image token unavailable (${authorization.status})`);
  const { token } = await authorization.json();
  const download = await fetch(`${registry}/blobs/sha256:${layer}`, {
    headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(40_000),
  });
  if (!download.ok) throw new Error(`Group Host image layer unavailable (${download.status})`);
  const bytes = Buffer.from(await download.arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== layer) throw new Error("Unexpected Group Host image digest");
  const archive = join(directory, "group-host-layer.tar.gz");
  await writeFile(archive, bytes, { flag: "wx", mode: 0o600 });
  const { stdout } = await run("tar", ["-xOzf", archive, "usr/local/bin/group-host"], {
    encoding: "buffer", maxBuffer: 64 * 1024 * 1024,
  });
  const binary = join(directory, "group-host");
  await writeFile(binary, stdout, { flag: "wx", mode: 0o700 });
  const symbols = await run("readelf", ["--dyn-syms", "--wide", binary]);
  if (!/\bUND\s+bind@GLIBC_/.test(symbols.stdout)) throw new Error("Cannot restrict the Group Host bind address");
  return binary;
}

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return `http://127.0.0.1:${server.address().port}`;
}

function multikey({ x, y }) {
  // Multicodec p256-pub followed by the compressed SEC1 public key.
  const bytes = Buffer.from([0x80, 0x24, 2 + (Buffer.from(y, "base64url").at(-1) % 2), ...Buffer.from(x, "base64url")]);
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let value = BigInt(`0x${bytes.toString("hex")}`);
  let encoded = "";
  while (value > 0n) {
    encoded = alphabet[Number(value % 58n)] + encoded;
    value /= 58n;
  }
  return `z${encoded}`;
}

function directoryAndIdentity(publicKey) {
  const operations = new Map();
  const validDid = /^\/did:plc:[a-z2-7]{24}$/;
  const server = createServer(async (request, response) => {
    const path = new URL(request.url, "http://127.0.0.1").pathname;
    const address = `127.0.0.1:${server.address().port}`;
    const send = (value) => response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(value));
    if (request.method === "GET" && path === "/.well-known/did.json") {
      const id = `did:web:${address.replace(":", "%3A")}`;
      return send({ id, alsoKnownAs: ["at://matt.test"], verificationMethod: [
        { id: `${id}#atproto`, type: "Multikey", controller: id, publicKeyMultibase: multikey(publicKey) },
      ] });
    }
    if (validDid.test(path)) {
      if (request.method === "POST" && !operations.has(path)) {
        try {
          const body = await Array.fromAsync(request);
          operations.set(path, JSON.parse(Buffer.concat(body).toString()));
          return send({});
        } catch {
          return response.writeHead(400).end();
        }
      }
      if (request.method === "GET" && operations.has(path)) {
        const operation = operations.get(path);
        const id = path.slice(1);
        return send({ id, alsoKnownAs: operation.alsoKnownAs, verificationMethod:
          Object.entries(operation.verificationMethods).map(([name, key]) => ({
            id: `${id}#${name}`, type: "Multikey", controller: id, publicKeyMultibase: key.replace("did:key:", ""),
          })), service: Object.entries(operation.services).map(([name, service]) => ({
            id: `#${name}`, type: service.type, serviceEndpoint: service.endpoint,
          })) });
      }
    }
    response.writeHead(404).end();
  });
  return server;
}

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

async function provision(origin, member, memberKey, path) {
  const audience = `did:web:${new URL(origin).host.replace(":", "%3A")}`;
  async function memberCall(nsid, body) {
    const token = await new SignJWT({ lxm: nsid, jti: randomBytes(12).toString("base64url") })
      .setProtectedHeader({ typ: "JWT", alg: "ES256" }).setIssuer(member).setAudience(audience)
      .setIssuedAt().setExpirationTime("1 minute").sign(memberKey);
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

  const scope = `atproto ${privateAccess}&authority=self repo:com.atproto.lexicon.schema?action=create repo:test.nclt.room?action=create`;
  const app = await authorize(origin, memberCall, repo, member, scope);
  await writeFile(path, JSON.stringify({
    origin, repo, space, collection, member, scope: app.tokens.scope, clientId: app.clientId,
    key: app.key, refreshToken: app.tokens.refresh_token,
  }), { flag: "wx", mode: 0o600 });
}

if (!process.env.PA_SCRATCH_JOB || !process.argv[2] || process.platform !== "linux" || process.arch !== "x64") {
  throw new Error("Run the Linux x64 Group Host fixture in managed scratch with a new fixture directory");
}

process.umask(0o077);
const directory = resolve(process.argv[2]);
await mkdir(directory, { mode: 0o700 });
const binary = await pinnedBinary(directory);
const restriction = join(directory, "loopback.so");
await run("cc", ["-shared", "-fPIC", "-Wall", "-Wextra", "-Werror",
  fileURLToPath(new URL("./group-host-loopback.c", import.meta.url)), "-o", restriction, "-ldl"]);

const placeholder = createServer();
const origin = await listen(placeholder);
await promisify(placeholder.close.bind(placeholder))();
const port = new URL(origin).port;
const keys = await generateKeyPair("ES256", { extractable: true });
const identity = directoryAndIdentity(await exportJWK(keys.publicKey));
const localDirectory = await listen(identity);
const member = `did:web:${new URL(localDirectory).host.replace(":", "%3A")}`;
// The loader splits LD_PRELOAD on spaces and colons. Use a fixed path inside the private fixture directory.
const host = spawn(binary, [], { cwd: directory, stdio: "ignore", env: {
  LD_PRELOAD: "./loopback.so", PORT: port, PUBLIC_URL: origin, DATA_DIR: join(directory, "data"),
  PLC_URL: localDirectory, HANDLE_RESOLVERS: localDirectory, DNS_SERVERS: "127.0.0.1:9",
  DID_WEB_SCHEME: "http", HOST_ADMINS: member, ACTOR_SEARCH: localDirectory,
  PDS_CRAWLERS: "", SIGNUP_PDS: localDirectory, RUST_LOG: "error",
} });
const exited = once(host, "exit");
const stop = Promise.withResolvers();
for (const signal of ["SIGINT", "SIGTERM", "disconnect"]) process.once(signal, stop.resolve);
try {
  let health;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (host.exitCode !== null || host.signalCode !== null) throw new Error("Group Host exited while starting");
    health = await fetch(new URL("/xrpc/_health", origin), { signal: AbortSignal.timeout(1000) })
      .then((response) => response.json()).catch(() => undefined);
    if (health) break;
    await delay(50);
  }
  if (health?.version !== version || health.commit !== revision) throw new Error("Expected the pinned Group Host release");
  const listeners = (await readFile("/proc/net/tcp", "utf8")).split("\n").flatMap((line) => {
    const [, local, , status] = line.trim().split(/\s+/);
    return status === "0A" && local.endsWith(`:${Number(port).toString(16).toUpperCase().padStart(4, "0")}`) ? [local] : [];
  });
  if (listeners.length !== 1 || !listeners[0].startsWith("0100007F:")) throw new Error("Group Host did not bind only to loopback");
  const configPath = join(directory, "group-host.json");
  await provision(origin, member, keys.privateKey, configPath);
  if (process.send) process.send(configPath);
  else console.log(configPath);
  await Promise.race([stop.promise, exited.then(() => { throw new Error("Group Host exited"); })]);
} finally {
  host.kill("SIGTERM");
  identity.closeAllConnections();
  identity.close();
}
