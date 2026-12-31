# Iteration 008 · Create an Organization locally implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Clara creates Wildflower from her empty home and opens Wildflower Ski Days again after a restart. A second installation independently identifies both and the originating Account.

**Architecture:** The signed-in browser and assistant use one application. Identity and Access keeps registration in SQLite. Sharing connects an Account to a Group and Data writes Database events to its private Space.

**Tech Stack:** Node 24, TypeScript, React, SQLite, Emmett, local PDS and PLC, Group Host 0.15.0, Mailpit, Docker Compose, Cucumber and Playwright.

**Spec:** [Iteration design](design.md)

**Delivery.** [Verified locally and with Docker Compose on Ubuntu](verification.md). The [Mac walkthrough](verification.md#mac-walkthrough) left the exact address comparison open. Real Bluesky consent remains untested.

**Iteration:** [Two stories](../../story-map.yaml) with [008 examples](../../../features/create-organization.feature) and the [first Database](../../../features/private-table.feature). Stop at an empty Database. Matt retains decisions about joining, recovery, migration and any alternative if external consent fails.

## Global Constraints

- Keep Cells UUIDs independent of handles and DIDs. One verified Account per request. The Group Host checks current permissions. Only administrators and their authorised readers can see the private link to the original DID.
- Fictional data only. Preserve 007, the Table and Rooms demos and their stored events. Never disclose tokens, keys or passwords. Record each check and any gaps in verification.md beside this plan during delivery.
- Work through examples individually. For each new test run the indicated command before and after the change, observe the missing behaviour, then require a pass. Commit each task separately. For shared steps use this.setup for Givens and this.driver for actions and observations.

## Review Focus

Changing the signed-in person, losing a creation reply, revoking a permission or opening an identically named Organization must never expose another person’s data. Test without the first operator’s files or expected values. Distinguish the seeded provider, actual Bluesky, Linux Compose and Matt’s Mac.

---

### Task 1: A founder can authorise a private Space on a real local host

**Acceptance:** A local PDS proves the initiating DID. The Group Host creates a private invite-only Group with an opaque handle, grants setup once, then grants private read and create. Anonymous reads fail.

**Files:** Add demo/organizations.compose.yaml, demo/organization-identity.mjs, packages/host/src/provision.ts and packages/acceptance/organization-live.test.ts. Reuse demo/compose.yaml pins, demo/provision.mjs flow and packages/host/src/group-host{,-oauth}.ts.

**Interfaces:** Produce provision(name: string, member: string, proof: ServiceProof) returning a Promise of the protected Group connection. ServiceProof takes a method name and returns Promise<string>. Use openAtprotoStreamStore with the connection.

- [x] Drive the host test with `node --import tsx --test packages/acceptance/organization-live.test.ts`. Assert `assert.equal(connection.member, did)`, `assert.equal(connection.scope.includes("repo:"), false)` and a successful private round trip. Check anonymous denial.
- [x] Make PDS state, keys and PLC operations survive service restarts. Bind ports to loopback, seed outside Cells and allow only the exact provisioning client.
- [x] Use provisionGroup and temporary Space creation permission, revoke it and verify a separate grant. Prove the result against the pinned host before building screens.
- [x] Rerun the host test and commit the working local connection.

### Task 2: Each Account sees its own durable Organizations and Databases

**Acceptance:** Sharing and Data cover creation, same names, interrupted setup, retry, denied access and attribution. A previously committed OrganizationCreated without a DID remains readable.

**Files:** packages/application/src/{organization,index,queries}.ts, packages/host/src/organizations.ts, packages/host/tests/organizations.test.ts. Reuse packages/storage/src/{sqlite,atproto}.ts.

**Interfaces:** Consume provision from task 1. Produce an Account-bound Cells with execute and query, and inspectOrganization(store: StreamStore) for authorised read-only reconstruction.

- [x] Run `node --import tsx --test packages/host/tests/organizations.test.ts`. Assert `assert.equal(provisions, 1)` across concurrent calls and lost responses. Expect no incomplete entry, rejection on mismatched intent and denial after revocation.
- [x] Reserve request IDs durably before setup. Store only protected connection details and progress locally. Use existing command validation, append OrganizationCreated with creator DID, retain DatabaseCreated and recheck the Group on reads and retries.
- [x] Test returning to the original IDs and inspecting prior events with and without a creator link. Rerun the focused suite and commit.

### Task 3: Clara and Bryan can create from their signed-in homes

**Acceptance:** Exercise each [008 example](../../../features/create-organization.feature) and the existing first Database example. Clara and Bryan enter just a name. A System administrator has no shortcut. An interrupted setup stays invisible.

**Files:** packages/host/src/{join,identity,identity-oauth,join-sessions}.ts, packages/http/src/join.ts, packages/mcp/src/invitations.ts, packages/ui/src/{Join,Home,Database,main}.tsx, packages/acceptance/{cucumber.mjs,support/{world,join,organizations}.ts}, features/create-organization.feature.

**Interfaces:** Bind task 2 to the active session. Reuse CreateOrganization, CreateDatabase, ListOrganizations, ListDatabases and ListTables through HTTP and MCP. Sign-in alone retains 007’s identity-only permission.

- [x] Move examples into features as they become executable. Run `npm test -- features/create-organization.feature` by individual name or example line. Assert `assert.deepEqual(await this.driver.listTables(path), [])` with the original IDs. Check access denial through the chosen interface.
- [x] Replace hard-coded empty lists in connected mode. Keep personal proof server-side and bind any further consent to the request. Check cancellation and identity switches. Keep the same ID on retry. Limit tools and screens to this slice.
- [x] Run `npm run verify -- scenarios` and `npm run verify -- browser`. Commit the signed-in journey and regression tests.

### Task 4: Try the journey and open it independently with the first installation stopped

**Acceptance:** Verify the independent example through a separate reader and restart the live stack. Confirm the same name works for another founder. Explore a stale link after changing accounts.

**Files:** scripts/organizations.mjs, package.json, packages/acceptance/organization-live.test.ts, packages/acceptance/support/organization-reader.ts, .github/workflows/rooms.yml, docs/demos/organizations.md, docs/story-map.yaml and docs/iterations/README.md.

**Interfaces:** Read-only permission from task 1, inspection from task 2 and task 3’s signed-in server. Launch with `npm run organizations` and exercise with `npm run test:organizations`.

- [x] Check `assert.deepEqual(discovered, expected)` outside a child given only the Group location and separate read-only connection. Test write refusal and missing attribution. Verify a browser and connected assistant on local services.
- [x] Document launch, stop, restart and explicit reset. Leave real Bluesky and Mac observations separate.
- [x] Exercise persistent services with Compose on CI after approval to publish the branch.
- [x] Run `npm run verify` and the live check. Record revision, results and limits, update the map and ledger with verified outcomes only and commit.
