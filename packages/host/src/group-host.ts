import { Unavailable } from "@cells/application";
import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { open, rename, rm } from "node:fs/promises";
import { importJWK } from "jose";
import { z } from "zod";
import type { AtprotoEventStoreOptions } from "emmett-atproto";
import { groupHostProof } from "./group-host-oauth.js";

export const configSchema = z.object({
  origin: z.url(), repo: z.string().regex(/^did:plc:[a-z2-7]{24}$/),
  space: z.string(), collection: z.string().min(1), member: z.string().startsWith("did:"),
  clientId: z.string().min(1), scope: z.string().min(1), refreshToken: z.string().min(1),
  key: z.object({ kty: z.literal("EC"), crv: z.literal("P-256"),
    x: z.string(), y: z.string(), d: z.string() }),
});

export const tokenSchema = z.object({
  sub: z.string(), member: z.string(), scope: z.string(), token_type: z.literal("DPoP"),
  access_token: z.string().min(1), refresh_token: z.string().min(1), expires_in: z.number().positive(),
});

export async function loadConfig(path: string) {
  await using file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  const info = await file.stat();
  if (!info.isFile() || (info.mode & 0o077) !== 0 || info.uid !== process.getuid?.()) {
    throw new Error("Group Host config must be accessible only to its owner");
  }
  const text = await file.readFile("utf8");
  try {
    return configSchema.parse(JSON.parse(text));
  } catch {
    throw new Error("Invalid Group Host config");
  }
}

export async function saveConfig(path: string, config: z.infer<typeof configSchema>) {
  const replacement = `${path}.${randomUUID()}`;
  const file = await open(replacement, "wx", 0o600);
  try {
    try {
      await file.writeFile(JSON.stringify(config));
      await file.sync();
    } finally {
      await file.close();
    }
    await rename(replacement, path);
  } finally {
    await rm(replacement, { force: true });
  }
}

export async function openGroupHost(configPath: string): Promise<{
  atproto: AtprotoEventStoreOptions;
  publicFetch: typeof fetch;
}> {
  const config = await loadConfig(configPath);
  const origin = new URL(config.origin);
  if (origin.protocol !== "http:" || origin.hostname !== "127.0.0.1" || config.origin !== origin.origin
      || !config.space.startsWith(`at:space/${config.repo}/`)) {
    throw new Error("Expected a loopback Group Host with a Space owned by its group");
  }
  const { d, ...publicKey } = config.key;
  const key = await importJWK(config.key, "ES256");
  if (!(key instanceof CryptoKey)) throw new Error("Expected a Group Host proof key");
  const prove = groupHostProof(key, publicKey);
  let session: { token: string; expiresAt: number } | undefined;
  let pending: Promise<string> | undefined;

  async function refresh() {
    const response = await prove(new Request(new URL("/oauth/token", origin), {
      method: "POST", signal: AbortSignal.timeout(15_000), body: new URLSearchParams({
        client_id: config.clientId, grant_type: "refresh_token", refresh_token: config.refreshToken,
      }),
    }));
    if (!response.ok) {
      if (response.status === 400 && (await response.clone().json().catch(() => undefined))?.error === "invalid_grant") {
        await response.body?.cancel();
        throw new Unavailable();
      }
      await response.body?.cancel();
      throw new Error(`Group Host session refresh failed (${response.status})`);
    }
    const result = tokenSchema.safeParse(await response.json().catch(() => undefined));
    const granted = result.success && result.data;
    if (!granted || granted.sub !== config.repo || granted.member !== config.member
        || granted.scope !== config.scope || granted.refresh_token === config.refreshToken) {
      throw new Error("Group Host refreshed an unexpected session");
    }
    config.refreshToken = granted.refresh_token;
    await saveConfig(configPath, config);
    session = { token: granted.access_token, expiresAt: Date.now() + granted.expires_in * 1000 };
    return session.token;
  }

  function accessToken() {
    if (session && session.expiresAt > Date.now() + 30_000) return Promise.resolve(session.token);
    return pending ??= refresh().finally(() => { pending = undefined; });
  }

  function authenticated(allowed: ReadonlySet<string>): typeof fetch {
    return async (input, init) => {
      const request = new Request(input, { ...init, redirect: "error" });
      const url = new URL(request.url);
      if (url.origin !== origin.origin || !allowed.has(`${request.method} ${url.pathname}`)
          || request.headers.has("atproto-proxy")) {
        throw new Error("Request is outside the configured Group Host transport");
      }
      return prove(request, await accessToken());
    };
  }

  await accessToken();
  return {
    atproto: { pds: config.origin, repo: config.repo, space: config.space, collection: config.collection,
      authenticatedFetch: authenticated(new Set([
        "GET /xrpc/com.atproto.space.listRecords", "POST /xrpc/com.atproto.space.applyWrites",
      ])) },
    publicFetch: authenticated(new Set([
      "POST /xrpc/com.atproto.repo.createRecord", "POST /xrpc/com.atproto.repo.putRecord",
    ])),
  };
}
