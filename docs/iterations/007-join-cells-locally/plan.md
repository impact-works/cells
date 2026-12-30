# Iteration 007 · Join Cells locally implementation plan

> **For agentic workers** — Use [subagent-driven-development](../../../.agents/skills/subagent-driven-development/SKILL.md) or [executing-plans](../../../.agents/skills/executing-plans/SKILL.md) after approval. Track each step below.

[Verification results and limits](verification.md) · [Demo guide](../../demos/join-cells.md)

**Goal** — Matt invites Clara and Bryan through MCP. Each joins on a laptop, signs out and returns to the same Account with no Organizations.

**Architecture** — One local process serves the browser and one stdio MCP connection. Identity and Access owns the Invitation decisions and rebuilds the Account lookup from private SQLite events. The host verifies identities and holds sessions in memory.

**Tech stack** — Node.js 24, TypeScript, Emmett, SQLite, React, MCP SDK, Cucumber, Playwright and the unmodified reference PDS.

**Spec** — [Design and walkthrough](design.md) · [Six examples](../../../features/join-cells.feature)

**Iteration** — [Create an Account and the 007 cards](../../story-map.yaml). Leave passwordless sign-in, recovery, identity linking, Organization membership, Spaces and hosting for later. Return errors on interrupted or uncertain operations. No automatic repair, deployment or hosted smoke tests.

## Global constraints

- Use the [Identity and Access vocabulary](../../lexicon.md#identity-and-access). Keep this store separate from the existing demo files and Organization repositories. Keep both demo launchers working.
- In the paths below, package names are relative to `packages/`. Export new application and adapter entry points through their existing `src/index.ts`. Keep provider SDKs and environment variables in the host.
- The [same application](../../adrs/0001-share-one-application-package.md) serves both interfaces. Only MCP manages Invitations. A participant can start joining or returning through MCP, finish private steps in the browser, inspect their Account and sign out. Never give the assistant a personal link, password, cookie or provider token.
- Use fictional data and isolated local services. Redact secrets from evidence, request logs and errors. Keep stdio stdout exclusively for MCP.

## Review focus

Can someone take Matt’s authority by signing in in a different tab? Can two Invitations create two Accounts for one DID? Can an old link succeed after a provider round trip? Can the email status of an earlier issue overwrite the latest one? Tasks 1–4 cover these risks.

## Test cycle for each example

Exercise one scenario at a time from the [executable examples](../../../features/join-cells.feature). The steps are in `acceptance/support/identity.ts`. Follow [BDD automation](../../../.agents/skills/bdd-automation/SKILL.md). Run from the repository root, changing `name` to the current title.

```sh
name='The first Invitation'
npm test -- --name "^$name$"
npm run test:direct:file -- --name "^$name$"
npm run test:mcp -- --name "^$name$"
npm run build
npm run test:browser:scenarios -- --name "^$name$"
```

Start with the direct example. Observe the missing outcome, implement it and repeat. Drive each adapter from its first missing observation. Expect one passing scenario per profile at the end. A setup failure proves nothing about a later assertion. If behaviour already exists, identify what the test adds and drop duplicates. Record commands, revisions, outcomes and gaps per [delivery guidance](../../../.agents/skills/writing-plans/iteration-delivery.md). Run `npm run lint && npm run typecheck && npm run unit` before each task commit.

## Task 1 · Matt sends the first Invitation

**Acceptance** — “The first Invitation”. An empty Cells store, a configured administrator, one pending Invitation and one message accepted by the test inbox.

- [x] Register the steps in `acceptance/cucumber.mjs`. In `acceptance/support/world.ts` select the join fixture by feature URI. Preserve the [typed setup/driver split](../../../packages/acceptance/README.md) and the existing Table and publishing hooks. In `acceptance/support/join.ts` give every scenario its own clock, provider, inbox and store. Use memory by default and SQLite for file and interface profiles. Run the first example and observe the missing message.
- [x] Run all Givens directly against the application. After setup, use the same application instance for actions and observations through the selected interface. Connect the real MCP server and SDK client with paired in-memory transports in tests. Use Playwright against loopback HTTP for browser steps and MCP for administration. Read mail from the fake inbox. Close all resources after each scenario.
- [x] In `application/src/invitation.ts` decide `CreateInvitation → InvitationCreated`. Extend `CellsEvent` in `application/src/store.ts`. In `application/src/identity.ts` use `StreamStore.read`, `append` and `listStreams("Invitation-")` for issuance and inspection. Match the verified caller DID to configuration for every management operation, including reads. Matt needs no prior Account.
- [x] Generate an unpredictable secret, store its verifier and issue time, append at the expected version, then submit one personal link with a forwarding warning. Keep the inbox result per Invitation and issue in SQLite via `storage/src/sqlite.ts` with a memory fake. A refused submission leaves a pending Invitation. An unknown outcome reports an error. In `application/tests/invitation.test.ts` check refusal, unknown outcome and no submission on append failure.
- [x] Add `demo/join.compose.yaml` and `demo/join-identity.mjs` using the existing demo Dockerfile, pinned PDS and PLC, a loopback test inbox and fictional Matt and Bryan identities. Document setup, Matt’s seeded DID, inbox, reset and the MCP launch configuration in `docs/demos/join-cells.md`. Verify Matt can authenticate against the local PDS before building the rest of the flow.
- [x] In `host/src/join.ts` compose the store, local adapters, stdio and loopback HTTP server. Close both on disconnect. Add a silent npm launcher in the root `package.json`. Reuse the asset loader in `host/src/http.ts` and request safeguards in `http/src/index.ts`. Serve session routes in `http/src/join.ts`. Select `ui/src/Join.tsx` from `ui/src/main.tsx` for this host only.
- [x] In `mcp/src/invitations.ts` start a connection-specific sign-in. Show the identity and request explicit approval in the browser. Bind the result once to that waiting connection. Expose `create_invitation`, `list_invitations` and `get_invitation`. Reject caller-supplied authority. In `mcp/tests/tools.test.ts` deny unconfirmed and mismatched callers, check list and detail agree and inspect the full reply for secrets. In `http/tests/requests.test.ts` reject cross-origin writes and browser administration.
- [x] Complete confirmation through the browser in Playwright and through the same session handler with the fake provider in MCP tests. Assert `assert.equal(inbox.messages.length, 1)` and check Matt sees both Pending and Sent. Complete the test cycle and commit `Let the configured administrator invite someone through MCP`.

**Handoff** — In `application/src/identity.ts`, bind calls to a verified principal. Provide `createInvitation(email: string): Promise<InvitationSummary>`, `listInvitations(): Promise<InvitationSummary[]>` and `getInvitation(id: string): Promise<InvitationSummary>`. Return only ID, email, lifecycle status, expiry and current email status. Use `CELLS_SYSTEM_ADMIN_DID` as the host configuration.

## Task 2 · Clara joins and returns with email

**Acceptance** — “Someone accepts an Invitation by email” and then “Someone returns after joining with email”. Finish the first cycle before starting the second.

- [x] In the acceptance example, issue directly through Task 1’s application setup. Observe the missing Account after confirmation. Implement the link and password form in `ui/src/Join.tsx`. Use the invited email. Opening the link alone must leave it usable.
- [x] In `host/src/identity.ts` create Clara’s identity on the local PDS only after confirmation. In `application/src/identity.ts` check the link before provisioning. After provider success, serialize acceptances, reread the current issue, check expiry and look up the verified DID across accepted streams. In `application/src/invitation.ts` decide `AcceptInvitation → InvitationAccepted` with a stable Account ID and DID. Append at the observed version before granting access.
- [x] Test competing acceptances in `application/tests/invitation.test.ts`. For two links and one DID, assert `assert.equal(accepted.length, 1)`. Repeat use of one link must fail. On provider or commit uncertainty issue no session, even if the PDS already created an identity.
- [x] In `http/src/join.ts` keep an opaque session per browser. Show the signed-in identity and empty Organization list using the empty state from `ui/src/Home.tsx` without demo creation controls. In `mcp/src/invitations.ts` let the participant request a browser handoff, inspect their confirmed Account and sign out. Use separate test connections for Matt and Clara. Complete the acceptance cycle including Matt’s status query.
- [x] For the return example create Clara directly and start signed out. Observe the missing sign-in result. Verify her email and password with the PDS, look up the DID, and assert `assert.equal(returned.id, original.id)`. An unknown DID creates nothing. Verify logout invalidates the old session and reopening SQLite restores the lookup. Complete the return cycle and commit `Let Clara join and return with a Cells-hosted identity`.

**Handoff** — Use `type Account = { id: string, did: string }`, `acceptInvitation(link: string, verifiedDid: string): Promise<Account>` and `findAccount(verifiedDid: string): Promise<Account | undefined>` in the application. Only trusted provider results supply the DID. No Account stream or persisted session.

## Task 3 · Bryan brings an existing identity

**Acceptance** — “Someone checks an existing AT Protocol account before joining”. Cancel at the handle review, reopen the link, accept, sign out and return with the same DID.

- [x] Set up Bryan’s Invitation directly. Observe the missing identity review. Extend `ui/src/Join.tsx` and `http/src/join.ts` with existing-account sign-in and explicit confirmation. Keep the pending attempt in the host, bound to the initiating browser. Cancellation discards that attempt and leaves the Invitation pending.
- [x] In `host/src/identity.ts` use the seeded local provider by default. Add opt-in Bluesky and handle-based OAuth using a maintained AT Protocol client in `host/package.json` and the root lockfile. Request only `atproto`. Verify issuer, callback state and DID. Keep invitation details local. Reuse Task 2’s acceptance and return calls. Never infer identity from a matching email. Document the opt-in path for Bryan or Matt in `docs/demos/join-cells.md`.
- [x] In `host/tests/identity.test.ts` use fake provider responses to reject a mismatched callback and confirm that a changed handle still finds the original Account. In `acceptance/browser.test.ts` keep Clara and Bryan in separate contexts. Signing out of one leaves the other signed in and Matt’s MCP authority unchanged. Complete the cycle and commit `Let Bryan confirm and reuse his existing identity`.

## Task 4 · Matt replaces or withdraws an Invitation

**Acceptance** — “A System administrator replaces an expired Invitation”, followed by “A System administrator revokes a pending Invitation”.

- [x] Start with a direct Invitation. Advance the clock to exactly seven days. Check expiry on read and acceptance. Implement `reissueInvitation(id: string): Promise<InvitationSummary>` in Task 1’s service and `ReissueInvitation → InvitationReissued` in the aggregate. Expose `reissue_invitation`. Replace the secret and restart seven days for pending or expired Invitations. Verify only the replacement works and a late first submission result cannot replace the second status. Finish this cycle.
- [x] Start the revocation cycle with a fresh pending Invitation. Implement `revokeInvitation(id: string): Promise<InvitationSummary>`, `RevokeInvitation → InvitationRevoked` and `revoke_invitation` in the same files. Only pending Invitations can be revoked. Verify the link fails and Matt sees the revoked status.
- [x] In `application/tests/invitation.test.ts` pause after provider sign-in, replace or revoke the link and finish the old attempt. Assert no acceptance. Reject reissue or revocation after either final event. Complete the cycle and commit `Let Matt replace or revoke Invitations`.

## Task 5 · Keep personal handles out of email signup

**Changed rule** — Clara used to review a public username derived from her email. Under the [revised rule](design.md#rules) she joins with just her invited email and password. Keep the same six examples. Bryan still checks his existing identity.

- [ ] Update Clara’s signup and return in `features/join-cells.feature` and the acceptance steps. Show her email on signup, home, return and assistant approval. Check that no generated handle or DID appears in her ordinary journey through the browser or assistant. Keep an explicit confirmation before granting MCP access.
- [ ] In the host, generate a random opaque handle only at provisioning. Use a valid label of at most 18 characters before `.test`, independent of personal data. Exercise the provider boundary including a long address. Keep the verified DID as the Account key. Do not use the invited email as proof of identity or to label Bryan.
- [ ] Update affected interfaces and tests. Check Bryan’s review, cancellation and return, plus Matt’s first approval. Inspect the email screens at both widths. Commit the change and repeat full verification and the native walkthrough before delivery.

## Delivery

- [x] From the first browser run, inspect desktop and 390px captures of connection approval, email signup and existing identity review, empty home and invalid links as they become available. Match the existing Cells home. Check that the identity and confirmation action remain visible and distinguishable. Use [visual review](../../development/visual-review.md) and exclude secrets.
- [x] After moving the last example, remove the empty draft and update links here and in `design.md`. Run `npm run verify`. Expect all six examples in each of four profiles and all existing regressions green. Follow the [verification guide](../../development/verification.md) for separate live demo checks.
- [x] Replay [Matt’s walkthrough](design.md#what-matt-can-try-on-his-mac) on Linux with the actual stdio launcher, local PDS and inbox. Explore switching identities mid-signup and using two tabs with an old link. Check that each person returns to the right Account after sign-out. Keep any optional real Bluesky check separate and manual.
- [x] Create `verification.md` with observed results and unverified boundaries. Link it here. Update `docs/story-map.yaml` and `docs/iterations/README.md` for demonstrated outcomes only. Commit the evidence and demo instructions.
