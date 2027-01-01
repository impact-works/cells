import { randomBytes } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { Unavailable, commandSchema, publishViewSchema, querySchema, type AccountCells } from "@cells/application";
import { createLoopbackServer, InvalidRequest, json, postJson, type Frontend, type ReportFailure } from "./server.js";

export interface ConnectionSessions {
  verify(challenge: string, identifier: string, password: string): Promise<ConnectionReview>;
  review(challenge: string, identity: JoinPrincipal): ConnectionReview;
  confirm(challenge: string, review: string): void;
}

type ProviderIdentity = { did: string; handle: string };
export type JoinPrincipal = ProviderIdentity | { did: string; email: string };
type ConnectionReview = (ProviderIdentity | { email: string }) & { review: string };
type JoinAccount = JoinPrincipal & { id: string; organizations: [] };

export type IdentityPurpose =
  | { kind: "join"; link: string; challenge?: string }
  | { kind: "return" }
  | { kind: "connection"; challenge: string };
export interface ExistingIdentityAttempts {
  oauth: boolean;
  start(token: string, purpose: IdentityPurpose, credentials: { handle?: string; password?: string }): Promise<URL | undefined>;
  callback(token: string, params: URLSearchParams): Promise<void>;
  review(token: string): ProviderIdentity & { kind: IdentityPurpose["kind"] | "not-joined"; review: string };
  cancel(token: string, review: string): void;
  confirm(token: string, review: string): Promise<
    | { kind: "join"; account: JoinAccount; challenge?: string }
    | { kind: "return"; account: JoinAccount }
    | { kind: "connection"; principal: ProviderIdentity; challenge: string }
  >;
}

export interface JoinAccounts {
  existing?: ExistingIdentityAttempts;
  inspectSystemInvitation(link: string): Promise<{ email: string }>;
  acceptSystemInvitation(link: string, password: string): Promise<JoinAccount>;
  signIn(email: string, password: string): Promise<JoinAccount>;
}

function browserAccount(account: JoinAccount, connected: boolean) {
  if (connected) return "email" in account ? { id: account.id, email: account.email } : { id: account.id, handle: account.handle };
  if (!("email" in account)) return account;
  const { id, email, organizations } = account;
  return { id, email, organizations };
}

const cookie = "cells_join_session";
const cookieAttributes = "Path=/; HttpOnly; SameSite=Strict";
const attemptCookie = "cells_identity_attempt";
function browserToken(request: IncomingMessage, name = cookie) {
  return request.headers.cookie?.split(/;\s*/).find((entry) => entry.startsWith(`${name}=`))?.slice(name.length + 1) ?? "";
}

function setAttemptCookie(response: ServerResponse, token: string) {
  // The provider returns in a top-level navigation from another site.
  response.appendHeader("Set-Cookie", `${attemptCookie}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token ? 600 : 0}`);
}

function fields<Key extends string>(body: unknown, keys: Key[]): Record<Key, string> {
  if (!body || typeof body !== "object" || Object.keys(body).length !== keys.length) throw new InvalidRequest();
  const values = body as Record<Key, unknown>;
  for (const key of keys) {
    if (!Object.hasOwn(values, key) || typeof values[key] !== "string" || !values[key]) throw new InvalidRequest();
  }
  return values as Record<Key, string>;
}

function identityInput(body: unknown) {
  if (!body || typeof body !== "object") throw new InvalidRequest();
  const { kind, link, challenge, handle, password, ...extra } = body as Record<string, unknown>;
  if (Object.keys(extra).length || [link, challenge, handle, password].some((value) =>
    value !== undefined && (typeof value !== "string" || !value))) throw new InvalidRequest();
  const credentials = { handle: handle as string | undefined, password: password as string | undefined };
  if (kind === "join" && typeof link === "string") {
    return { purpose: { kind, link, challenge: challenge as string | undefined }, credentials } as const;
  }
  if (kind === "return" && !link && !challenge) return { purpose: { kind }, credentials } as const;
  if (kind === "connection" && !link && typeof challenge === "string") return { purpose: { kind, challenge }, credentials } as const;
  throw new InvalidRequest();
}

export function createJoinHttpServer(sessions: ConnectionSessions, accounts: JoinAccounts, frontend: Frontend, reportFailure: ReportFailure, cells?: AccountCells & {
  consent?: {
    review(challenge: string): string;
    start(challenge: string, cookie: string): Promise<string>;
    complete(cookie: string, params: URLSearchParams): Promise<string>;
  };
}) {
  const oauth = accounts.existing?.oauth ? '<meta name="cells-identity" content="oauth">' : "";
  const index = Buffer.from(frontend.index.toString().replace("<head>", `<head><meta name="cells-mode" content="join">${oauth}${cells ? '<meta name="cells-organizations" content="enabled">' : ""}`));
  const browsers = new Map<string, JoinAccount>();

  function startSession(request: IncomingMessage, response: ServerResponse, account: JoinAccount) {
    browsers.delete(browserToken(request));
    const token = randomBytes(32).toString("base64url");
    browsers.set(token, account);
    response.appendHeader("Set-Cookie", `${cookie}=${token}; ${cookieAttributes}`);
    return browserAccount(account, Boolean(cells));
  }

  return createLoopbackServer({ ...frontend, index }, async (request, response) => {
    response.setHeader("Referrer-Policy", "no-referrer");
    const existing = accounts.existing;
    const attempt = () => browserToken(request, attemptCookie);
    const path = request.url ?? "";
    if (request.method === "GET" && path.split("?")[0] === "/api/identity/callback") {
      let location = "/identity";
      try {
        if (!existing) throw new Unavailable();
        await existing.callback(attempt(), new URL(path, "http://127.0.0.1").searchParams);
      } catch {
        location = "/identity?failed";
      }
      response.writeHead(303, { Location: location }).end();
      return true;
    }
    if (cells?.consent && request.method === "GET" && path.split("?")[0] === "/api/group/callback") {
      let location = "/authorize?failed";
      try {
        const result = await cells.consent.complete(browserToken(request, "cells_creation"), new URL(path, "http://127.0.0.1").searchParams);
        location = result.startsWith("/organizations/") ? result : "/organizations/" + result;
      } catch { /* Keep provider details out of responses. */ }
      response.writeHead(303, { Location: location }).end();
      return true;
    }
    const account = () => browsers.get(browserToken(request));
    if (request.url === "/api/account" && request.method === "GET") {
      const signedIn = account();
      json(response, 200, { account: signedIn ? browserAccount(signedIn, Boolean(cells)) : null });
      return true;
    }
    if (cells && (path === "/api/execute" || path === "/api/query" || path === "/api/public-view")) {
      try {
        await postJson(request, response, async body => {
          if (path === "/api/public-view") {
            if (!cells.readPublic) throw new Unavailable();
            return cells.readPublic(fields(body, ["path"]).path);
          }
          const principal = account();
          if (!principal || request.headers["x-cells-account"] !== principal.id) throw new Unavailable();
          const app = cells(principal, () => account() === principal);
          if (path === "/api/query") {
            const parsed = querySchema.safeParse(body);
            if (!parsed.success) throw new InvalidRequest();
            return app.query(parsed.data);
          }
          const publication = publishViewSchema.safeParse(body);
          if (publication.success) {
            if (!app.publishView) throw new Unavailable();
            return app.publishView(publication.data);
          }
          const parsed = commandSchema.safeParse(body);
          if (!parsed.success) throw new InvalidRequest();
          return app.execute(parsed.data);
        });
      } catch (error) {
        if (error instanceof Unavailable) json(response, 404, { error: "Unavailable" });
        else {
          reportFailure("HTTP", path, error);
          json(response, 503, { error: "Could not finish the request" });
        }
      }
      return true;
    }
    const operations = {
      "/api/group/review": (body: unknown) => {
        if (!cells?.consent) throw new Unavailable();
        return { action: cells.consent.review(fields(body, ["challenge"]).challenge) };
      },
      "/api/group/start": async (body: unknown) => {
        if (!cells?.consent) throw new Unavailable();
        const token = randomBytes(32).toString("base64url");
        const location = await cells.consent.start(fields(body, ["challenge"]).challenge, token);
        response.appendHeader("Set-Cookie", `cells_creation=${token}; Path=/api/group; HttpOnly; SameSite=Lax; Max-Age=600`);
        return { location };
      },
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
        if (cells && (!account() || request.headers["x-cells-account"] !== account()?.id)) throw new Unavailable();
        browsers.delete(browserToken(request));
        response.setHeader("Set-Cookie", `${cookie}=; ${cookieAttributes}; Max-Age=0`);
        return { signedOut: true };
      },
      "/api/join/inspect": async (body: unknown) => {
        await accounts.inspectSystemInvitation(fields(body, ["link"]).link);
        return { available: true };
      },
      "/api/join/email": (body: unknown) => accounts.inspectSystemInvitation(fields(body, ["link"]).link),
      "/api/join/accept": async (body: unknown) => {
        const { link, password } = fields(body, ["link", "password"]);
        return startSession(request, response, await accounts.acceptSystemInvitation(link, password));
      },
      "/api/identity/start": async (body: unknown) => {
        if (!existing || (existing.oauth && !request.headers.host?.startsWith("127.0.0.1:"))) throw new Unavailable();
        const { purpose, credentials } = identityInput(body);
        const token = randomBytes(32).toString("base64url");
        const location = await existing.start(token, purpose, credentials);
        setAttemptCookie(response, token);
        return { location: location?.href ?? "/identity" };
      },
      "/api/identity/review": (body: unknown) => {
        fields(body, []);
        if (!existing) throw new Unavailable();
        return existing.review(attempt());
      },
      "/api/identity/cancel": (body: unknown) => {
        const { review } = fields(body, ["review"]);
        if (!existing) throw new Unavailable();
        existing.cancel(attempt(), review);
        setAttemptCookie(response, "");
        return { cancelled: true };
      },
      "/api/identity/confirm": async (body: unknown) => {
        const { review } = fields(body, ["review"]);
        if (!existing) throw new Unavailable();
        const confirmed = await existing.confirm(attempt(), review);
        setAttemptCookie(response, "");
        if (confirmed.kind === "connection") {
          const { challenge, principal } = confirmed;
          sessions.confirm(challenge, sessions.review(challenge, principal).review);
          return { connected: true };
        }
        startSession(request, response, confirmed.account);
        return { signedIn: true, challenge: confirmed.kind === "join" ? confirmed.challenge : undefined };
      },
    };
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
  }, (pathname) => {
    if (cells && (pathname.startsWith("/organizations/") || pathname === "/authorize" ||
      /^\/[^/]+\/views\/[^/]+$/.test(pathname))) return true;
    return ["/", "/identity", "/connect", "/connect/join"].includes(pathname) || /^\/join\/[^/]+$/.test(pathname);
  });
}
