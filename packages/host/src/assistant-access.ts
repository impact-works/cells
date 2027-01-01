import { createHash, randomBytes, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Unavailable } from "@cells/application";
import type { JoinPrincipal } from "@cells/http";
import { mcpAuthRouter } from "@modelcontextprotocol/sdk/server/auth/router.js";
import type { OAuthServerProvider, AuthorizationParams } from "@modelcontextprotocol/sdk/server/auth/provider.js";
import { InvalidGrantError, InvalidRequestError, InvalidTokenError } from "@modelcontextprotocol/sdk/server/auth/errors.js";
import { withProof } from "./personal-proof.js";

type Principal = JoinPrincipal & { id: string };
type Client = { id: string; name: string; redirect: string };
type Request = AuthorizationParams & { client: Client; until: number };
type Code = Request & { principal: Principal };
const secret = () => randomBytes(32).toString("base64url");
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const claude = { id: "cells-claude", name: "Claude", redirect: "https://claude.ai/api/mcp/auth_callback" };

export type AssistantAccess = ReturnType<typeof assistantAccess>;
export function assistantAccess({ file, origin, browser, clients = [claude], now = Date.now }: {
  file: string; origin: string; browser: string | (() => string); clients?: Client[]; now?: () => number;
}) {
  const issuerUrl = new URL(origin);
  const resource = new URL("/mcp", issuerUrl);
  const pending = new Map<string, Request>();
  const codes = new Map<string, Code>();
  // Personal proof stays in memory. A fresh process can require proof again for Group Host operations.
  const people = new Map<string, Principal>();
  const db = new DatabaseSync(file);
  db.exec(`
    CREATE TABLE IF NOT EXISTS assistants (
      id TEXT PRIMARY KEY, account TEXT NOT NULL, person TEXT NOT NULL, client TEXT NOT NULL,
      resource TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL,
      access TEXT UNIQUE NOT NULL, until INTEGER NOT NULL, refresh TEXT UNIQUE NOT NULL);
    CREATE TABLE IF NOT EXISTS rotated (
      hash TEXT PRIMARY KEY, grant_id TEXT REFERENCES assistants(id) ON DELETE CASCADE);
  `);

  function forget(id: string) {
    db.prepare("DELETE FROM assistants WHERE id=?").run(id);
    people.delete(id);
  }
  function prune() {
    for (const entries of [pending, codes]) {
      for (const [id, item] of entries) if (item.until <= now()) entries.delete(id);
    }
    for (const { id } of db.prepare("SELECT id FROM assistants WHERE expires<=?").all(now())) forget(String(id));
  }
  function active(id: string) {
    return !!db.prepare("SELECT 1 FROM assistants WHERE id=? AND resource=? AND expires>?").get(id, resource.href, now());
  }
  function authenticate(token: string) {
    const row = db.prepare("SELECT * FROM assistants WHERE access=? AND resource=? AND until>?").get(hash(token), resource.href, now());
    if (!row) return;
    const id = String(row.id);
    const principal: Principal = people.get(id) ?? JSON.parse(String(row.person));
    people.set(id, principal);
    return { id, principal, clientId: String(row.client), until: Number(row.until) };
  }
  function credentials(expires: number) {
    const start = now();
    const until = Math.min(expires, start + 900_000);
    const access_token = secret(), refresh_token = secret();
    return {
      values: [hash(access_token), until, hash(refresh_token)],
      tokens: { access_token, refresh_token, token_type: "Bearer", expires_in: Math.floor((until - start) / 1000) },
    };
  }
  function lookup(code: string, client: string) {
    const item = codes.get(code);
    if (!item || item.client.id !== client || item.until <= now()) throw new InvalidGrantError("Invalid or expired grant");
    return item;
  }
  function checkRequest(target?: URL, scopes?: string[]) {
    if ((target && target.href !== resource.href) || scopes?.some(scope => scope !== "offline_access")) throw new InvalidRequestError("Invalid authorization request");
  }
  const provider: OAuthServerProvider = {
    clientsStore: {
      async getClient(id) {
        const client = clients.find(c => c.id === id);
        if (client) return { client_id: id, client_name: client.name, redirect_uris: [client.redirect], token_endpoint_auth_method: "none" };
      },
    },
    async authorize({ client_id }, params, res) {
      prune();
      checkRequest(params.resource, params.scopes);
      const client = clients.find(c => c.id === client_id);
      if (!client || params.redirectUri !== client.redirect || !/^[\w-]{43}$/.test(params.codeChallenge)) throw new InvalidRequestError("Invalid authorization request");
      const challenge = secret();
      pending.set(challenge, { ...params, client, until: now() + 600_000 });
      res.redirect(302, (typeof browser === "function" ? browser() : browser) + "/connect#" + challenge);
    },
    async challengeForAuthorizationCode(client, code) { return lookup(code, client.client_id).codeChallenge; },
    async exchangeAuthorizationCode(client, code, _verifier, redirect, target) {
      const item = lookup(code, client.client_id);
      if (redirect !== item.client.redirect || (target && target.href !== resource.href)) throw new InvalidGrantError("Invalid or expired grant");
      codes.delete(code);
      const id = randomUUID();
      const expires = now() + 30 * 86_400_000;
      const { values, tokens } = credentials(expires);
      db.prepare("INSERT INTO assistants VALUES (?,?,?,?,?,?,?,?,?,?)")
        .run(id, item.principal.id, JSON.stringify(item.principal), client.client_id, resource.href, now(), expires, ...values);
      people.set(id, item.principal);
      return tokens;
    },
    async exchangeRefreshToken(client, token, scopes, target) {
      checkRequest(target, scopes);
      const digest = hash(token);
      const row = db.prepare("SELECT id,expires FROM assistants WHERE refresh=? AND client=? AND resource=? AND expires>?")
        .get(digest, client.client_id, resource.href, now());
      if (!row) {
        const replay = db.prepare("SELECT id FROM assistants JOIN rotated ON id=grant_id WHERE hash=? AND client=? AND resource=?")
          .get(digest, client.client_id, resource.href);
        if (replay) forget(String(replay.id));
        throw new InvalidGrantError("Invalid or expired grant");
      }
      const { values, tokens } = credentials(Number(row.expires));
      db.exec("BEGIN IMMEDIATE");
      try {
        db.prepare("INSERT INTO rotated VALUES (?,?)").run(digest, row.id!);
        db.prepare("UPDATE assistants SET access=?, until=?, refresh=? WHERE id=?").run(...values, row.id!);
        db.exec("COMMIT");
      } catch (error) { db.exec("ROLLBACK"); throw error; }
      return tokens;
    },
    async verifyAccessToken(token) {
      const grant = authenticate(token);
      if (!grant) throw new InvalidTokenError("Invalid access token");
      return { token, clientId: grant.clientId, expiresAt: Math.floor(grant.until / 1000), scopes: [], resource };
    },
    async revokeToken(client, { token }) {
      const row = db.prepare("SELECT id FROM assistants WHERE client=? AND resource=? AND (access=? OR refresh=?)")
        .get(client.client_id, resource.href, hash(token), hash(token));
      if (row) forget(String(row.id));
    },
  };

  function waiting(challenge: string) {
    const item = pending.get(challenge);
    if (!item || item.until <= now()) throw new Unavailable();
    return item;
  }
  return {
    router: mcpAuthRouter({ issuerUrl, resourceServerUrl: resource, provider, scopesSupported: ["offline_access"], resourceName: "Cells" }),
    clientName: (challenge: string) => waiting(challenge).client.name,
    finish(challenge: string, person?: Principal) {
      const item = waiting(challenge);
      pending.delete(challenge);
      const callback = new URL(item.client.redirect);
      callback.searchParams.set("iss", issuerUrl.href);
      if (item.state !== undefined) callback.searchParams.set("state", item.state);
      if (person) {
        const code = secret();
        const { id, did } = person;
        const principal = withProof("email" in person ? { id, did, email: person.email } : { id, did, handle: person.handle }, person);
        codes.set(code, { ...item, principal, until: now() + 60_000 });
        callback.searchParams.set("code", code);
      } else callback.searchParams.set("error", "access_denied");
      return callback.href;
    },
    authenticate, active,
    list(account: string) {
      prune();
      return db.prepare("SELECT id,client,created,expires FROM assistants WHERE account=? ORDER BY created DESC")
        .all(account).map(row => ({
          id: String(row.id), name: clients.find(c => c.id === row.client)?.name ?? "Assistant",
          createdAt: new Date(Number(row.created)).toISOString(), expiresAt: new Date(Number(row.expires)).toISOString(),
        }));
    },
    disconnect(account: string, id: string) {
      if (!db.prepare("SELECT 1 FROM assistants WHERE id=? AND account=?").get(id, account)) throw new Unavailable();
      forget(id);
    },
    close() { db.close(); people.clear(); codes.clear(); pending.clear(); },
  };
}
