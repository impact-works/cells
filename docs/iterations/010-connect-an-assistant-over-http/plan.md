# Iteration 010 · Connect an assistant over HTTP implementation plan

> **For agentic workers:** Use subagent-driven-development or executing-plans to implement this plan task-by-task.

**Goal:** Connect Claude Desktop to running Cells, starting with the first invitation and continuing through ordinary Organization work.

**Architecture:** Cells issues credentials for its own HTTP endpoint. The browser authenticates the person and the shared application checks current Permissions. Keep the interactive browser on loopback and isolate the connector listener for an optional HTTPS tunnel.

**Tech Stack:** Node 24, TypeScript, Emmett, SQLite, MCP SDK 1.32.3, React, Cucumber and Playwright.

**Spec:** [Iteration design](design.md) · [Verification and outstanding live checks](verification.md)

**Iteration:** Identity and Access, with unchanged Sharing, Data and Publishing rules. Use [joining](../../../features/join-cells.feature), [Organizations](../../../features/create-organization.feature), [Tables](../../../features/private-table.feature) and [publication](../../../features/publish-view.feature). Leave hosting, narrower grants and membership changes for later.

## Global Constraints

- Same application commands and queries, one verified DID per Account. No role arguments, permission picker or routine second approval. Never send a password, invitation link, private provider credential or Group Host grant to an assistant.
- Use direct application setup for Givens. Exercise each new example separately. Run a focused check before and after changing behaviour, record the actual failure or justify retaining existing coverage. Use managed scratch on PA. Commit only the task files after checking the diff.
- Keep the loopback browser at 127.0.0.1:4175. Separate the connector at 127.0.0.1:4176/mcp in the same process. Use CELLS_MCP_ORIGIN for an explicitly configured HTTPS origin. No public tunnel during automated tests. Use fictional data.

## Review Focus

Account creation races, invitation side effects, mixed-up clients, callback and token binding, restart and revocation, expiry during pending actions, protection of the local development services, public reading, elicitation and reauthentication.

---

### Task 1: Matt gets his Account on first sign-in

**Acceptance:** On an empty installation Matt can sign in, invite Clara and create NCLT with one Account. Bryan still needs an invitation. Clara cannot invite Nina. See the first two rules in the design.

**Files:** packages/application/src/{identity,store}.ts and tests, packages/host/src/identity.ts and tests, scripts/seed.ts, features/join-cells.feature, packages/acceptance/support/{identity,join,organization-fixture,organizations}.ts as needed.

**Interfaces:** Add identity.signIn(verifiedDid: string): Promise<Account> for completed identity checks. Keep findAccount read-only. Keep the verified principal and personal proof for the host.

- [x] Exercise the first sign-in, cancellation, concurrent return, prior invitation history and operator change. Assert equal Account IDs after reopen, no fabricated invitation, and an unknown DID refused.
- [x] Run npm test --workspace @cells/application and the focused host tests. Observe today's missing Account.
- [x] Implement CreateAccount → AccountCreated privately at the installation, coordinating with invitation acceptance. Check operator configuration at use. Update the host and seed. Keep existing invited Accounts readable.
- [x] Strengthen the first invitation example and add Clara's denied invitation with unchanged inbox and list. Verify Matt's own Organization via the existing journey or focused host test. Run npm test -- features/join-cells.feature plus file, MCP and browser profiles, unit and typecheck. Commit.

### Task 2: An assistant can obtain, refresh and lose access

**Acceptance:** A registered client completes a browser-bound code exchange. Authorisation survives a fresh process, browser sign-out and short access token expiry. Disconnect or expiry ends access and refresh for that connection only.

**Files:** Create packages/host/src/assistant-access.ts and packages/host/tests/assistant-access.test.ts, with focused sibling modules as needed. Reuse packages/host/src/join-sessions.ts and SDK OAuth support. Keep durable state under the private installation root.

**Interfaces:** Provide a factory for a disposable access service with private SQLite storage, clock, issuer, browser origin and fixed clients. Expose OAuth HTTP handling, browser challenge completion and cancellation, lookup of the active principal by bearer token, list and disconnect by Account. Document concrete signatures for the integration task.

- [x] Write focused tests with a controlled client, fake time and temporary database. Drive discovery, exact callback, state, issuer, S256 PKCE, resource and one-use code checks through real SDK endpoints. Verify no grants before explicit completion.
- [x] Run node --import tsx --test packages/host/tests/assistant-access.test.ts and verify rejection or missing functionality before each change. The initial run caught a missing provider. See the evidence limits in [verification](verification.md).
- [x] Implement the SDK provider and routes. Pre-register public client cells-claude with https://claude.ai/api/mcp/auth_callback and support offline_access for refresh. Disable dynamic registration. Store opaque token verifiers, bind client, Account, resource and expiry. Use 10-minute pending requests, one-minute codes, 15-minute access and rotating refresh within 30 days of connection. Protect against reuse. Keep secrets out of URLs except standard redirects and temporary single-use handoffs.
- [x] Reopen storage, refresh, disconnect one of two clients, restart and check both old credentials refused. Check expiry, wrong client, verifier, resource and redirect, cancellation and replay. Verify scoped listing. Run focused tests, lint and typecheck. Commit.

### Task 3: Connect to the running server and manage access

**Acceptance:** Complete the first invitation over Streamable HTTP. Clara and Bryan connect through existing sign-in or join, see which client will act as them, work with their own Permissions and disconnect. Retain anonymous public reads and publishing safeguards.

**Files:** packages/host/src/{join,join-sessions,signed-in-cells,installation}.ts, packages/http/src/join.ts, packages/mcp/src/{invitations,tools}.ts, packages/ui/src/{Join,Home}.tsx and related routes, new connector listener and tests under packages/host, packages/acceptance/browser.test.ts and focused tests.

**Interfaces:** Consume Task 2 service. Keep web sessions separate. Expose /mcp and discovery, authorization, token and revocation routes only on the connector listener. Support list_connections and disconnect_connection for the signed-in Account via both interfaces.

- [x] Exercise real HTTP with the SDK client and a browser. Observe missing connector and test sign-in, cancel, existing session and invitation paths. Never auto-approve on GET. Test a browser identity change between display and approval.
- [x] Integrate OAuth with the browser. Bind the client, displayed identity and transaction. Return code and state only to the registered callback. Keep joining and provider review. Provide a named connection list and disconnect on the person's home.
- [x] Authenticate every request including established MCP sessions. Keep the tool set and existing application checks. Support elicitation, caller isolation, anonymous public reading and HTTP authentication challenges. Reject bad Host, Origin and credentials. Keep provider action handoffs working, including email reauthentication when proof has expired.
- [x] Exercise the first invitation, simultaneous clients, cancelled consent, revocation during pending work and refresh after restart. Run npm run unit, npm run test:browser, npm run typecheck and npm run lint. Commit.

### Task 4: Replace stdio and prove the complete journeys

**Acceptance:** All shared MCP examples run against HTTP. Seeded Clara changes Pine Ridge to Pine Hill, Bryan can read it publicly but cannot edit or open Kids. Matt cannot read Kids either. Closing a client leaves Cells running.

**Files:** packages/acceptance/support/{mcp,join,organization-fixture}.ts, packages/acceptance/{mcp,organization-live,publication-live,seed-live}.test.ts, packages/host/src/{join,stdio}.ts, package manifests, docs/development/running.md, packages/README.md and related documentation.

**Interfaces:** Use the same HTTP listener and SDK transport as Task 3. Keep direct Givens, independent public observations, restart semantics and browser profile coverage.

- [x] Migrate each real driver and live test, first showing which prior stdio assumption it makes. Check actual discovery, authorization and denied calls through HTTP, and test reconnect with the same grant.
- [x] Remove obsolete stdio launchers, exports, scripts and helper paths. Document empty and seeded startup, client setup, opt-in tunnel boundaries, sign-out, expiry and disconnect.
- [x] Run npm run verify. Check no stale runtime references. Commit.
- [ ] Run npm run test:services with isolated Compose on a Docker host.

### Delivery

- [ ] Replay the empty and seeded journeys with Docker and Claude Desktop.
- [x] Explore two browser identities with similar connections, disconnect and try pending work. Inspect desktop and 390px screenshots. Record fresh review, fixes and retests.
- [x] Record [verification](verification.md), update the story map, lexicon and iteration ledger with verified limits. Record Claude Desktop and Docker separately. A real Claude trial requires a person with that client and a safe tunnel. Keep unobserved outcomes explicit.
