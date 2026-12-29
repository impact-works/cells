# Iteration 007 · Join Cells locally implementation plan

**Draft for review.** [Design](design.md) · [Acceptance examples](join-cells.feature)

**Goal** — Matt invites two people through MCP. Both can join and return on his laptop.

**Approach** — One Node.js 24 process, one SQLite store, existing TypeScript packages. React for participants and stdio MCP for the assistant. Keep the existing demos unchanged. No hosted work or automatic recovery.

## Working agreement

Share one direct application setup helper across all profiles for `Given` steps and their continuations. Use the scenario’s store, clock, identity provider and inbox. Keep setup out of the product API. For a separate host process, finish setup before opening the same fixture in the host. Use the selected driver for the action and its visible result. Observe email in the test inbox and advance time through the test clock.

Use [inline](../../../.agents/skills/executing-plans/SKILL.md) or [delegated](../../../.agents/skills/subagent-driven-development/SKILL.md) delivery after approval. Move each [example](join-cells.feature) into `features/join-cells.feature` when implementing it. Keep one copy and update the links when done. Use one failing then passing example at a time. Drop duplicate coverage. Commit each working step separately.

### 1. Matt sends the first Invitation

- [ ] Start with **The first Invitation**. In `packages/acceptance/support/world.ts`, give this feature a direct setup helper and a selected driver. Register `support/identity.ts` in `packages/acceptance/cucumber.mjs`. Configure Matt directly. Exercise the invitation itself through the driver. Run `npm test -- features/join-cells.feature` and check the missing outcome.
- [ ] Add the Invitation decisions in `packages/application/src/invitation.ts` and extend `CellsEvent` in `store.ts`. Issue one secret link per Invitation, append at the expected version and submit after commit. In `packages/application/tests/invitation.test.ts` check one message, separate Sent and Failed results and denial for an ordinary Account.
- [ ] In `packages/host/src/join.ts` start the loopback web app alongside stdio. In `packages/mcp/src/invitations.ts` expose `invite_to_cells`, `list_invitations` and `get_invitation`. Bind the connection to a browser-confirmed identity. Match the configured DID in the application. Reject caller-supplied authority. Check a mismatched DID cannot read or send Invitations.
- [ ] Run `npm test --workspace @cells/application` and the first example through direct and MCP drivers. Confirm one pending Invitation, one email and no personal link in the tool response.

### 2. Clara joins and returns

- [ ] Drive the email acceptance and return examples. Add the participant screens in `packages/ui/src/Join.tsx` and session routes in `packages/http/src/join.ts`. Reuse the existing home. Show the proposed public username before confirmation.
- [ ] Implement `AcceptInvitation` in the application. Check the current link and verified DID, then record acceptance. Look up returning Accounts by DID. Verify a second use fails and signing out ends access.
- [ ] Let a participant start joining or signing in through `packages/mcp/src/index.ts`. Complete private steps in the browser. Use `packages/acceptance/support/identity.ts` to exercise the real tools, the browser and direct calls without exposing credentials to the assistant.
- [ ] Add an isolated `demo/join.compose.yaml` using the pinned local PDS and PLC and a test inbox. Wire the local adapters in `packages/host/src/join.ts`. Document the MCP launch configuration and how to find the inbox in `docs/demos/join-cells.md`. Prove Clara gets the same DID after signing out and returning. Check phone and desktop layouts on the first browser run.

### 3. Bryan brings an existing identity

- [ ] Drive the existing-account example. In `packages/host/src/identity.ts` separate the local test provider from opt-in real OAuth. Use a maintained AT Protocol client, verify the issuer, DID and callback state, and request only `atproto`. Add the dependency to `packages/host/package.json` and update the root lockfile.
- [ ] In `Join.tsx` offer Bluesky and handle entry. Show the returned handle before acceptance. Verify cancellation leaves the Invitation pending. Check that a changed handle still finds the same DID and a matching email alone grants nothing.
- [ ] In `packages/acceptance/browser.test.ts` use separate browser contexts for Clara and Bryan. Check signing out of one leaves the other and Matt’s MCP connection intact. Run `npm run verify -- browser` and inspect the actual screens.

### 4. Matt replaces or revokes an Invitation

- [ ] Drive the two remaining examples. Compute expiry at seven days. Add `ReissueInvitation` and `RevokeInvitation` to the same aggregate and expose `reissue_invitation` and `revoke_invitation` through MCP.
- [ ] Check the old link fails after replacement and that revocation during provider sign-in prevents acceptance. Reject changes to a final Invitation. Return errors directly.
- [ ] Run `npm run verify`. Require the shared feature to pass directly in memory and SQLite, through MCP and in Playwright with MCP handling administration. Run the existing demos’ applicable regressions separately per the [verification guide](../../development/verification.md).
- [ ] Replay the [Mac walkthrough](design.md#what-matt-can-try-on-his-mac) with the local PDS and inbox. Explore switching accounts mid-signup. Record results in `verification.md`, including whether real Bluesky was tried. Update the [story map](../../story-map.yaml) and [iteration history](../README.md) only for demonstrated outcomes.
