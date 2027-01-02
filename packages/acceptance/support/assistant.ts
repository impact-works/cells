import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import type { Page } from "playwright";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

// A registered public client. The callback is intercepted inside the browser test.
export const testClient = { id: "cells-test", name: "Claude", redirect: "http://127.0.0.1:55555/return" };

export function assistant(origin: string, registration = testClient) {
  const resource = origin + "/mcp";
  const client_id = registration.id, redirect_uri = registration.redirect;
  let client: Client | undefined;
  let state: string;
  let code_verifier: string;

  async function handoff(name: "sign_in" | "join" = "sign_in") {
    state = randomBytes(20).toString("hex");
    code_verifier = randomBytes(32).toString("base64url");
    const params = new URLSearchParams({
      client_id, redirect_uri, resource, response_type: "code", state, scope: "offline_access",
      code_challenge: createHash("sha256").update(code_verifier).digest("base64url"), code_challenge_method: "S256",
    });
    const response = await fetch(origin + "/authorize?" + params, { redirect: "manual" });
    assert.equal(response.status, 302);
    const url = new URL(response.headers.get("location")!);
    assert.equal(url.origin, origin);
    assert.equal(url.pathname, "/connect");
    if (name === "join") url.pathname += "/join";
    return url;
  }
  async function resume(accessToken: string) {
    await client?.close();
    client = new Client({ name: "test", version: "1" });
    await client.connect(new StreamableHTTPClientTransport(new URL(resource), {
      requestInit: { headers: { authorization: "Bearer " + accessToken } },
    }));
    return client;
  }
  async function finish(location: string) {
    const url = new URL(location);
    assert.equal(url.origin + url.pathname, redirect_uri);
    assert.equal(url.searchParams.get("state"), state);
    assert.equal(url.searchParams.get("iss"), origin + "/");
    const code = url.searchParams.get("code");
    assert.ok(code);
    const response = await fetch(origin + "/token", { method: "POST", body: new URLSearchParams({
      client_id, redirect_uri, resource, code, code_verifier, grant_type: "authorization_code",
    }) });
    assert.equal(response.status, 200);
    const tokens = await response.json();
    await resume(tokens.access_token);
    return tokens;
  }
  async function approve(page: Page, button = /^Connect Claude/) {
    const callback = Promise.withResolvers<string>();
    await page.route(redirect_uri + "?*", async route => {
      const url = route.request().url();
      await route.fulfill({ contentType: "text/html", body: "Connected" });
      callback.resolve(url);
    }, { times: 1 });
    await page.getByRole("button", { name: button }).click();
    await page.waitForURL(redirect_uri + "?*");
    return finish(await callback.promise);
  }
  async function refused() {
    const response = await fetch(resource, { method: "POST" });
    assert.equal(response.status, 401);
  }
  function tool(name: string, args?: Record<string, string>) {
    assert.ok(client);
    return client.callTool({ name, arguments: args });
  }
  return { handoff, resume, finish, approve, tool, refused, close: async () => { await client?.close(); } };
}
