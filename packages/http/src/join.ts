import { randomBytes } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { Unavailable, commandSchema, publishViewSchema, querySchema, type AccountCells } from "@cells/application";
import { createRequestHandler, loopbackServer, InvalidRequest, json, postJson, type Frontend, type ReportFailure } from "./server.js";

export type BrowserBinding = { key: string; did?: string; current(): boolean };
type AssistantConnection = { id: string; name: string; createdAt: string; expiresAt: string };
export interface ConnectionSessions {
  enabled?: boolean;
  clientName?(challenge: string, browser: BrowserBinding): string;
  verify(challenge: string, identifier: string, password: string, browser?: BrowserBinding): Promise<ConnectionReview>;
  review(challenge: string, identity: JoinPrincipal, browser?: BrowserBinding): ConnectionReview;
  confirm(challenge: string, review: string, browser?: BrowserBinding): Promise<string>;
  approve?(challenge: string, identity: JoinPrincipal, browser: BrowserBinding): Promise<string>;
  cancel?(challenge: string, browser: BrowserBinding): string;
  list?(account: string): AssistantConnection[];
  disconnect?(account: string, id: string): void;
}

type ProviderIdentity = { did: string; handle: string };
export type JoinPrincipal = ProviderIdentity | { did: string; email: string };
type ConnectionReview = (ProviderIdentity | { email: string }) & { review: string; client?: string };
type JoinAccount = JoinPrincipal & { id: string; organizations: [] };
type PublicationReturn = { path: string; accountId: string };

export type IdentityPurpose =
  | { kind: "join"; link: string; challenge?: string }
  | { kind: "return"; publication?: PublicationReturn }
  | { kind: "connection"; challenge: string };
export interface ExistingIdentityAttempts {
  start(token: string, purpose: IdentityPurpose, input: { handle: string }, browser?: BrowserBinding): Promise<URL>;
  authorization(token: string): { purpose: IdentityPurpose; browser?: BrowserBinding };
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
const attemptCookie = "cells_identity_attempt";
const groupCookie = "cells_creation";
function browserToken(request: IncomingMessage, name = cookie) {
  return request.headers.cookie?.split(/;\s*/).find((entry) => entry.startsWith(`${name}=`))?.slice(name.length + 1) ?? "";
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
  const { kind, link, challenge, handle, ...extra } = body as Record<string, unknown>;
  if (Object.keys(extra).length || typeof handle !== "string" || !handle || [link, challenge].some((value) =>
    value !== undefined && (typeof value !== "string" || !value))) throw new InvalidRequest();
  const input = { handle };
  if (kind === "join" && typeof link === "string") {
    return { purpose: { kind, link, challenge: challenge as string | undefined }, input } as const;
  }
  if (kind === "return" && !link && !challenge) return { purpose: { kind }, input } as const;
  if (kind === "connection" && !link && typeof challenge === "string") return { purpose: { kind, challenge }, input } as const;
  throw new InvalidRequest();
}

const groupId = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const groupPath = new RegExp(`^/organizations/${groupId}(?:/databases/${groupId}/tables/${groupId}(?:\\?review=publication)?)?$`, "i");
function groupLocation(result: string) {
  const path = result.startsWith("/organizations/") ? result : "/organizations/" + result;
  if (!groupPath.test(path)) throw new Unavailable();
  return path + "#group-confirmed";
}

export function createJoinHandler(sessions: ConnectionSessions, accounts: JoinAccounts, frontend: Frontend, reportFailure: ReportFailure, cells?: AccountCells & {
  consent?: {
    review(challenge: string): string;
    reviewDetails?(challenge: string, browserDid?: string): { action: string; email?: string };
    start(challenge: string, cookie: string): Promise<string>;
    complete(cookie: string, params: URLSearchParams): Promise<string>;
    reauthenticate?(challenge: string, password: string, browserDid?: string): Promise<string>;
    publicationReturn?(cookie: string, path: string): PublicationReturn | undefined;
  };
}, origin?: string) {
  const secure = origin?.startsWith("https:") ? "; Secure" : "";
  const cookieAttributes = "Path=/; HttpOnly; SameSite=Strict" + secure;
  function setAttemptCookie(response: ServerResponse, token: string) {
    // The provider returns in a top-level navigation from another site.
    response.appendHeader("Set-Cookie", `${attemptCookie}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token ? 600 : 0}${secure}`);
  }
  const index = Buffer.from(frontend.index.toString().replace("<head>", `<head><meta name="cells-mode" content="join">${cells ? '<meta name="cells-organizations" content="enabled">' : ""}${sessions.enabled ? '<meta name="cells-assistants" content="enabled">' : ""}`));
  const browsers = new Map<string, { account?: JoinAccount }>();

  function browserBinding(request: IncomingMessage, response?: ServerResponse): BrowserBinding {
    let key = browserToken(request);
    let browser = browsers.get(key);
    if (!browser) {
      if (!response) throw new Unavailable();
      key = randomBytes(32).toString("base64url");
      browser = {};
      browsers.set(key, browser);
      const token = key;
      setTimeout(() => browsers.delete(token), 600_000).unref();
      response.appendHeader("Set-Cookie", `${cookie}=${key}; ${cookieAttributes}; Max-Age=600`);
    }
    return { key, did: browser.account?.did, current: () => browsers.get(key) === browser };
  }

  function startSession(request: IncomingMessage, response: ServerResponse, account: JoinAccount) {
    browsers.delete(browserToken(request));
    const token = randomBytes(32).toString("base64url");
    browsers.set(token, { account });
    response.appendHeader("Set-Cookie", `${cookie}=${token}; ${cookieAttributes}`);
    return browserAccount(account, Boolean(cells));
  }

  return createRequestHandler({ ...frontend, index }, async (request, response) => {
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
      let location = "/group/authorize?failed";
      try {
        const result = await cells.consent.complete(browserToken(request, groupCookie), new URL(path, "http://127.0.0.1").searchParams);
        location = groupLocation(result);
      } catch { /* Keep provider details out of responses. */ }
      response.writeHead(303, { Location: location }).end();
      return true;
    }
    const account = () => browsers.get(browserToken(request))?.account;
    function signedInAccount() {
      const principal = account();
      if (!principal || request.headers["x-cells-account"] !== principal.id) throw new Unavailable();
      return principal;
    }

    async function startIdentity(purpose: IdentityPurpose, input: { handle: string }) {
      if (!existing || (!origin && !request.headers.host?.startsWith("127.0.0.1:"))) throw new Unavailable();
      const token = randomBytes(32).toString("base64url");
      const challenge = "challenge" in purpose ? purpose.challenge : undefined;
      const browser = challenge ? browserBinding(request, response) : undefined;
      if (challenge) {
        if (!sessions.clientName || !browser) throw new Unavailable();
        sessions.clientName(challenge, browser);
      }
      const location = await existing.start(token, purpose, input, browser);
      setAttemptCookie(response, token);
      return { location: location.href };
    }

    function connectionAuthorization() {
      if (!existing) throw new Unavailable();
      const { purpose, browser } = existing.authorization(attempt());
      const challenge = "challenge" in purpose ? purpose.challenge : undefined;
      if (!challenge) return;
      const current = browserBinding(request);
      if (!browser?.current() || current.key !== browser.key || !sessions.clientName) throw new Unavailable();
      return { challenge, browser: current, client: sessions.clientName(challenge, current) };
    }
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
          const principal = signedInAccount();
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
        }, origin);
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
        const { challenge } = fields(body, ["challenge"]);
        return cells.consent.reviewDetails?.(challenge, account()?.did) ?? { action: cells.consent.review(challenge) };
      },
      "/api/group/start": async (body: unknown) => {
        if (!cells?.consent) throw new Unavailable();
        const token = randomBytes(32).toString("base64url");
        const location = await cells.consent.start(fields(body, ["challenge"]).challenge, token);
        response.appendHeader("Set-Cookie", `${groupCookie}=${token}; Path=/api/group; HttpOnly; SameSite=Lax; Max-Age=600${secure}`);
        return { location };
      },
      "/api/group/identity": (body: unknown) => {
        const { handle, path } = fields(body, ["handle", "path"]);
        const previous = cells?.consent?.publicationReturn?.(browserToken(request, groupCookie), path);
        const publication = previous && groupPath.test(previous.path) ? previous : undefined;
        return startIdentity({ kind: "return", publication }, { handle });
      },
      "/api/group/reauthenticate": async (body: unknown) => {
        const { challenge, password } = fields(body, ["challenge", "password"]);
        if (!cells?.consent?.reauthenticate) throw new Unavailable();
        return { location: groupLocation(await cells.consent.reauthenticate(challenge, password, account()?.did)) };
      },
      "/api/session/details": (body: unknown) => {
        const { challenge } = fields(body, ["challenge"]);
        if (!sessions.clientName) throw new Unavailable();
        const browser = browserBinding(request, response);
        const client = sessions.clientName(challenge, browser);
        const signedIn = account();
        return { client, ...(signedIn && { review: sessions.review(challenge, signedIn, browser) }) };
      },
      "/api/session/verify": (body: unknown) => {
        const { challenge, identifier, password } = fields(body, ["challenge", "identifier", "password"]);
        return sessions.verify(challenge, identifier, password, sessions.enabled ? browserBinding(request, response) : undefined);
      },
      "/api/session/confirm": async (body: unknown) => {
        const { challenge, review } = fields(body, ["challenge", "review"]);
        return { location: await sessions.confirm(challenge, review, browserBinding(request)) };
      },
      "/api/session/cancel": (body: unknown) => {
        const { challenge } = fields(body, ["challenge"]);
        if (!sessions.cancel) throw new Unavailable();
        return { location: sessions.cancel(challenge, browserBinding(request)) };
      },
      "/api/connections/list": (body: unknown) => {
        fields(body, []);
        if (!sessions.list || !sessions.enabled) throw new Unavailable();
        return { connections: sessions.list(signedInAccount().id) };
      },
      "/api/connections/disconnect": (body: unknown) => {
        const { id } = fields(body, ["id"]);
        if (!sessions.disconnect || !sessions.enabled) throw new Unavailable();
        sessions.disconnect(signedInAccount().id, id);
        return { disconnected: true };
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
        if (body && typeof body === "object" && "challenge" in body) {
          const { link, password, challenge } = fields(body, ["link", "password", "challenge"]);
          const browser = browserBinding(request);
          if (!sessions.clientName || !sessions.approve || browser.did) throw new Unavailable();
          sessions.clientName(challenge, browser);
          const joined = await accounts.acceptSystemInvitation(link, password);
          const location = await sessions.approve(challenge, joined, browser);
          return { ...startSession(request, response, joined), location };
        }
        const { link, password } = fields(body, ["link", "password"]);
        return startSession(request, response, await accounts.acceptSystemInvitation(link, password));
      },
      "/api/identity/start": (body: unknown) => {
        const { purpose, input } = identityInput(body);
        return startIdentity(purpose, input);
      },
      "/api/identity/review": (body: unknown) => {
        fields(body, []);
        if (!existing) throw new Unavailable();
        const auth = connectionAuthorization();
        const review = existing.review(attempt());
        return auth ? { ...review, client: auth.client, challenge: auth.challenge } : review;
      },
      "/api/identity/cancel": (body: unknown) => {
        const { review } = fields(body, ["review"]);
        if (!existing) throw new Unavailable();
        const auth = connectionAuthorization();
        existing.cancel(attempt(), review);
        setAttemptCookie(response, "");
        return { cancelled: true, location: auth && sessions.cancel?.(auth.challenge, auth.browser) };
      },
      "/api/identity/confirm": async (body: unknown) => {
        const { review } = fields(body, ["review"]);
        if (!existing) throw new Unavailable();
        const auth = connectionAuthorization();
        const { purpose } = existing.authorization(attempt());
        if (auth?.browser.did && existing.review(attempt()).did !== auth.browser.did) throw new Unavailable();
        const confirmed = await existing.confirm(attempt(), review);
        setAttemptCookie(response, "");
        if (confirmed.kind === "connection") {
          if (!auth || !sessions.approve) throw new Unavailable();
          return { location: await sessions.approve(auth.challenge, confirmed.principal, auth.browser) };
        }
        const publication = purpose.kind === "return" ? purpose.publication : undefined;
        const resume = publication?.accountId === confirmed.account.id ? publication.path : undefined;
        const location = auth ? await sessions.approve?.(auth.challenge, confirmed.account, auth.browser) : resume;
        startSession(request, response, confirmed.account);
        return { signedIn: true, location };
      },
    };
    if (!Object.hasOwn(operations, path)) return false;
    try {
      await postJson(request, response, async (body) => operations[path as keyof typeof operations](body), origin);
    } catch (error) {
      const denied = error instanceof Unavailable;
      if (!denied) reportFailure("HTTP", path === "/api/session/verify" ? "session verify" : path, error);
      const message = path.startsWith("/api/join/") ? "Could not join Cells" : "Could not sign in to this connection";
      json(response, denied ? 403 : 500, { error: message });
    }
    return true;
  }, (pathname) => {
    if (cells && (pathname.startsWith("/organizations/") || pathname === "/group/authorize" ||
      /^\/[^/]+\/views\/[^/]+$/.test(pathname))) return true;
    return ["/", "/identity", "/connect", "/connect/join"].includes(pathname) || /^\/join\/[^/]+$/.test(pathname);
  });
}

export function createJoinHttpServer(...args: Parameters<typeof createJoinHandler>) {
  return loopbackServer(createJoinHandler(...args));
}
