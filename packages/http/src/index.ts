import { commandSchema, ConflictingId, publishViewSchema, querySchema, Unavailable, type Cells } from "@cells/application";
import { createRequestHandler, loopbackServer, InvalidRequest, json, postJson, type Frontend, type ReportFailure } from "./server.js";

export { loopback, type Frontend } from "./server.js";
export { createJoinHandler, createJoinHttpServer, type BrowserBinding, type ConnectionSessions, type ExistingIdentityAttempts, type IdentityPurpose, type JoinAccounts, type JoinPrincipal } from "./join.js";

async function handleRequest(cells: Cells, path: "/api/query" | "/api/execute", body: unknown) {
  if (path === "/api/query") {
    const query = querySchema.safeParse(body);
    if (query.success) return cells.query(query.data);
  } else {
    const publish = publishViewSchema.safeParse(body);
    if (publish.success) return cells.publishView(publish.data);
    const command = commandSchema.safeParse(body);
    if (command.success) return cells.execute(command.data);
  }
  throw new InvalidRequest();
}

export function createHttpServer(cells: Cells, frontend: Frontend, reportFailure: ReportFailure) {
  return loopbackServer(createRequestHandler(frontend, async (request, response) => {
    const path = request.url;
    if (path !== "/api/execute" && path !== "/api/query") return false;
    try {
      await postJson(request, response, (body) => handleRequest(cells, path, body));
    } catch (error) {
      if (error instanceof Unavailable) json(response, 404, { error: "Unavailable" });
      else if (error instanceof ConflictingId) json(response, 409, { error: "Conflicting ID" });
      else {
        reportFailure("HTTP", path === "/api/execute" ? "execute" : "query", error);
        json(response, 500, { error: "Request failed" });
      }
    }
    return true;
  }, (pathname) => pathname === "/" || pathname.startsWith("/organizations/")));
}
