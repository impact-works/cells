import { Unavailable } from "@cells/application";
import { createLoopbackServer, InvalidRequest, json, postJson, type Frontend, type ReportFailure } from "./server.js";

export interface ConnectionSessions {
  verify(challenge: string, identifier: string, password: string): Promise<{ handle: string; did: string; review: string }>;
  confirm(challenge: string, review: string): void;
}

function fields<Key extends string>(body: unknown, keys: Key[]): Record<Key, string> {
  if (!body || typeof body !== "object" || Object.keys(body).length !== keys.length) throw new InvalidRequest();
  const values = body as Record<Key, unknown>;
  for (const key of keys) {
    if (!Object.hasOwn(values, key) || typeof values[key] !== "string" || !values[key]) throw new InvalidRequest();
  }
  return values as Record<Key, string>;
}

export function createJoinHttpServer(sessions: ConnectionSessions, frontend: Frontend, reportFailure: ReportFailure) {
  const index = Buffer.from(frontend.index.toString().replace("<head>", '<head><meta name="cells-mode" content="join">'));
  return createLoopbackServer({ ...frontend, index }, async (request, response) => {
    response.setHeader("Referrer-Policy", "no-referrer");
    const path = request.url;
    if (path !== "/api/session/verify" && path !== "/api/session/confirm") return false;
    const verifying = path === "/api/session/verify";
    try {
      await postJson(request, response, async (body) => {
        if (verifying) {
          const { challenge, identifier, password } = fields(body, ["challenge", "identifier", "password"]);
          return sessions.verify(challenge, identifier, password);
        }
        const { challenge, review } = fields(body, ["challenge", "review"]);
        sessions.confirm(challenge, review);
        return { confirmed: true };
      });
    } catch (error) {
      const denied = error instanceof Unavailable;
      if (!denied) reportFailure("HTTP", verifying ? "session verify" : "session confirm", error);
      json(response, denied ? 403 : 500, { error: "Could not sign in to this connection" });
    }
    return true;
  }, (pathname) => pathname === "/" || pathname === "/connect");
}
