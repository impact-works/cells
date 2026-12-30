import { randomBytes } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { Unavailable, type Account } from "@cells/application";
import { createLoopbackServer, InvalidRequest, json, postJson, type Frontend, type ReportFailure } from "./server.js";

export interface ConnectionSessions {
  verify(challenge: string, identifier: string, password: string): Promise<{ handle: string; did: string; review: string }>;
  review(challenge: string, identity: { did: string; handle: string }): { handle: string; did: string; review: string };
  confirm(challenge: string, review: string): void;
}

type BrowserAccount = Account & { handle: string; organizations: [] };
export interface JoinAccounts {
  inspectInvitation(link: string): Promise<{ email: string; handle: string }>;
  acceptInvitation(link: string, password: string): Promise<BrowserAccount>;
  signIn(email: string, password: string): Promise<BrowserAccount>;
}

const cookie = "cells_join_session";
const cookieAttributes = "Path=/; HttpOnly; SameSite=Strict";
function browserToken(request: IncomingMessage) {
  return request.headers.cookie?.split(/;\s*/).find((entry) => entry.startsWith(`${cookie}=`))?.slice(cookie.length + 1) ?? "";
}

function fields<Key extends string>(body: unknown, keys: Key[]): Record<Key, string> {
  if (!body || typeof body !== "object" || Object.keys(body).length !== keys.length) throw new InvalidRequest();
  const values = body as Record<Key, unknown>;
  for (const key of keys) {
    if (!Object.hasOwn(values, key) || typeof values[key] !== "string" || !values[key]) throw new InvalidRequest();
  }
  return values as Record<Key, string>;
}

export function createJoinHttpServer(sessions: ConnectionSessions, accounts: JoinAccounts, frontend: Frontend, reportFailure: ReportFailure) {
  const index = Buffer.from(frontend.index.toString().replace("<head>", '<head><meta name="cells-mode" content="join">'));
  const browsers = new Map<string, BrowserAccount>();

  function startSession(request: IncomingMessage, response: ServerResponse, account: BrowserAccount) {
    browsers.delete(browserToken(request));
    const token = randomBytes(32).toString("base64url");
    browsers.set(token, account);
    response.setHeader("Set-Cookie", `${cookie}=${token}; ${cookieAttributes}`);
    return account;
  }

  return createLoopbackServer({ ...frontend, index }, async (request, response) => {
    response.setHeader("Referrer-Policy", "no-referrer");
    const account = () => browsers.get(browserToken(request));
    if (request.url === "/api/account" && request.method === "GET") {
      json(response, 200, { account: account() ?? null });
      return true;
    }
    const operations = {
      "/api/session/verify": (body: unknown) => {
        const { challenge, identifier, password } = fields(body, ["challenge", "identifier", "password"]);
        return sessions.verify(challenge, identifier, password);
      },
      "/api/session/confirm": (body: unknown) => {
        const { challenge, review } = fields(body, ["challenge", "review"]);
        sessions.confirm(challenge, review);
        return { confirmed: true };
      },
      "/api/session/review-account": (body: unknown) => {
        const { challenge } = fields(body, ["challenge"]);
        const signedIn = account();
        if (!signedIn) throw new Unavailable();
        return sessions.review(challenge, signedIn);
      },
      "/api/session/sign-in": async (body: unknown) => {
        const { email, password } = fields(body, ["email", "password"]);
        return startSession(request, response, await accounts.signIn(email, password));
      },
      "/api/session/sign-out": (body: unknown) => {
        fields(body, []);
        browsers.delete(browserToken(request));
        response.setHeader("Set-Cookie", `${cookie}=; ${cookieAttributes}; Max-Age=0`);
        return { signedOut: true };
      },
      "/api/join/inspect": (body: unknown) => accounts.inspectInvitation(fields(body, ["link"]).link),
      "/api/join/accept": async (body: unknown) => {
        const { link, password } = fields(body, ["link", "password"]);
        return startSession(request, response, await accounts.acceptInvitation(link, password));
      },
    };
    const path = request.url ?? "";
    if (!Object.hasOwn(operations, path)) return false;
    try {
      await postJson(request, response, async (body) => operations[path as keyof typeof operations](body));
    } catch (error) {
      const denied = error instanceof Unavailable;
      if (!denied) reportFailure("HTTP", path === "/api/session/verify" ? "session verify" : path, error);
      const message = path.startsWith("/api/join/") ? "Could not join Cells" : "Could not sign in to this connection";
      json(response, denied ? 403 : 500, { error: message });
    }
    return true;
  }, (pathname) => pathname === "/" || pathname === "/connect" || pathname === "/connect/join" || /^\/join\/[^/]+$/.test(pathname));
}
