# 010 · Connect an assistant over HTTP

[Design](design.md) · [Plan](plan.md) · [Run Cells](../../development/running.md#start-empty-or-connect-an-assistant)

## Shared server rework · Awaiting acceptance

Matt reopened the MCP story because the split listeners did not match the planned deployment. The [connector test](../../../packages/host/tests/connector.test.ts) first returned 404 for the browser home page on the MCP server. A second test showed that the AT Protocol loopback client rejected an HTTPS callback.

The browser, API, OAuth and MCP now share one listener. The same test checks the handoff to `/connect`, discovery, Host and Origin checks, and refusal of browser cookies as MCP credentials. The [identity tests](../../../packages/host/tests/identity.test.ts) exercise both loopback and HTTPS callbacks with a fictional provider. Group consent uses `/group/authorize`, leaving `/authorize` for the assistant.

In Chromium, a local test mapped `cells.social` to a disposable TLS proxy that preserved the public Host header and forwarded all paths to port 4175. The operator signed in by email using the local PDS and approved a connection. A test client intercepted the Claude callback, exchanged the code with PKCE, initialized MCP and listed System invitations. The same check passed against the development server on loopback. No public DNS, tunnel or deployed site was involved.

Build, lint, type checking, 138 unit and integration tests, 38 browser tests and all 33 scenarios in each of the memory, SQLite, MCP and browser profiles passed. The AT Protocol suite passed after provisioning a disposable Space. The five service tests passed with native PDS, PLC, Mailpit and Group Host services. Docker Compose, ngrok, live Bluesky consent and Claude Desktop still need a trial. See [running behind HTTPS](../../development/running.md#run-behind-https).

## Earlier automated checks

The first clean `npm run verify` on `1f3354a` exposed a mismatch in the direct driver. It stopped at a connection review before Matt had an Account. The same example passed over HTTP MCP and in Chromium. After changing the direct driver to complete a returning sign-in, the example passed in memory and SQLite.

Clean archives of `b5f09ab` and the final code revision `15926bb` each passed `npm run verify` on Linux with Node 24.21.0 and Chromium 156.0.8078.4. All 33 scenarios (332 steps) passed in each of memory, SQLite, HTTP MCP and Chromium. All 135 unit and integration tests and 38 browser tests passed. The runner, lint, typecheck, UI build, landing page and npm audit also passed. npm warned about the deprecated `prebuild-install` package and install scripts for esbuild and sqlite3.

The final run used `git archive 15926bb` in an empty managed scratch directory, with `CELLS_CHROMIUM_EXECUTABLE` pointing to the installed Chromium and `npm run verify -- --archive <full-commit-id>`. The [verification guide](../../development/verification.md#read-the-evidence) describes the retained report, logs and screenshots. Shared behaviour was checked across all four profiles. We did not capture a separate failing run for every migrated assertion.

The [joining scenarios](../../../features/join-cells.feature) start empty. Matt gets an ordinary Account and can issue the first System invitation. Clara’s attempt to invite Nina leaves both the invitation list and test inbox unchanged. This refusal already worked. We kept the new example because it observes both side effects through each interface.

[Access tests](../../../packages/host/tests/assistant-access.test.ts) exercise discovery, registered redirects, PKCE, code reuse, expiry, refresh rotation, replay and disconnect with a reopened SQLite store. [Transport tests](../../../packages/host/tests/connector.test.ts) exercise request authentication and isolation on an established connection. [Group action tests](../../../packages/host/tests/organization-sessions.test.ts) cover fresh proof when an assistant waits for publication approval.

The [HTTP MCP example](../../../packages/acceptance/mcp.test.ts) verifies that Clara can change Pine Ridge to Pine Hill, Bryan cannot overwrite it and neither Bryan nor Matt can open Kids. The anonymous client sees only the public reader.

The [MCP profile](../../../packages/acceptance/README.md) uses Streamable HTTP throughout. Joining and Organization journeys include a controlled client and browser callback. Isolated Table and publishing journeys supply a test identity at the transport boundary. External services are simulated in this suite.

## Exploratory checks and review

In Chromium, Clara connected two clients with the same name and opened a third approval. Switching the browser to Matt invalidated the pending approval. Matt could neither open Clara’s private Database nor disconnect her assistant. Clara disconnected one client from the other. The revoked client lost access on its next request. The second client and Matt’s connection kept working.

We inspected the signed-in approval and Connected assistants screens at 390 and 1440 pixels. The identity, client, expiry and actions fit. Home lets the person refresh the list and distinguishes multiple connections to the same client.

A separate launch check used three successive Node processes, one temporary installation and a local identity fake. A controlled SDK client used the registered Claude client ID and intercepted the callback locally. Each process served the UI, the authentication challenge and both OAuth discovery documents. The second refreshed the connection and returned the original operator Account. After assistant sign-out the third refused both refresh and access.

Review led to fixes for revocation after a connector origin change, refreshing Home after another tab connects and obtaining fresh provider proof if it expired during publication review. A whole-branch review covered `b5f09ab`. A follow-up browser review caught a lost destination when someone returned through AT Protocol after a publication changed. In `15926bb`, the same Account returns to the updated review without another submission. Focused HTTP and Chromium checks passed and re-review found no further material issues. One browser can have one pending external provider sign-in at a time. A superseded attempt fails and can be restarted.

## Still to verify

- Run [the service suite](../../development/verification.md#local-services-and-ci) with Docker. The [empty installation](../../../packages/acceptance/organization-live.test.ts) checks browser readback and restarting the host. The [seeded installation](../../../packages/acceptance/seed-live.test.ts) checks Clara’s public correction, Bryan’s refused edit and private Table denials for both Bryan and Matt. Docker was unavailable on this Linux host.
- Follow the [Claude Desktop walkthrough](../../development/running.md#try-claude-desktop-with-fictional-data) with an isolated installation. Confirm the registered client, callback and refresh work with Claude, then check first invitation, seeded edit, refused access and disconnect. The SDK tests intercepted the callback. We opened no tunnel and did not test macOS, Claude Desktop or a live external identity provider.
