# Iteration 002 · Emmett AT Protocol adapter

> Use the executing-plans skill to implement this plan inline. The [verification record](../../verification.md#iteration-002--emmett-at-protocol-adapter) gives the full and live results for `f2395eb`. The initial pre-implementation failing run remains unobserved.

**Goal.** Replay and discover private event streams on a disposable local Spaces-capable PDS through the existing Cells application.

**Architecture.** A separate TypeScript `emmett-atproto` workspace implements the exact-version stream contract. The Cells local host adapts it to `OrganizationStore`. The [iteration design](design.md) specifies the wire and concurrency contract.

**Constraints.** Pin Emmett 1.0.0-rc.2, preserve the four existing application scenarios, use one local PDS and one personal Space with fictional data, and run disposable work in managed scratch. Keep private connection credentials outside the repository and evidence. Commit locally on the isolated branch.

## Task 1 · Establish the adapter contract

Files are `packages/emmett-atproto/package.json`, `src/index.ts`, `src/records.ts`, and `tests/emmett-atproto.test.ts`.

- [x] Write contract tests before implementation for first append, exact versions, event metadata and numeric replay, page traversal, malformed history and safe handling of service and transport failures.
- [ ] Observe the initial failure before implementation. Managed scratch refused the command before the tests started.
- [x] Implement `openAtprotoEventStore({pds, space, repo, collection, authenticatedFetch})` with `readStream`, `appendToStream` and `listStreams`. Use a single create-only batch and keep transport errors distinguishable from version conflicts.
- [x] Run the same check and typecheck. Expect all adapter cases to pass.

## Task 2 · Use the store through Cells

Files are `packages/local/src/{atproto,index,http,stdio}.ts`, `tests/store.test.ts`, `tests/support/{world,direct,child}.ts`, workspace manifests and the lockfile.

- [x] Add the AT Protocol backend to the shared store contract and select it explicitly in the unchanged Cucumber features' direct driver.
- [x] Implement `openAtprotoOrganizationStore` and opt-in `openCells` configuration. Translate established Emmett version conflicts and discover the Organization stream from the first event. Bind the backend at the host and keep the fake Cells Account checks.
- [x] Rerun shared tests and all four application scenarios on a real server. Expect them to pass, including a restart in a separate process.

## Task 3 · Prove behavior on a disposable PDS

Files are `tests/atproto-live.test.ts`, `tests/support/atproto-demo.ts`, local bootstrap scripts, and the reproduction and evidence docs.

- [x] Check upstream source and run the raw XRPC checks. Assert that a successful explicit-key create followed by a batch with a fresh key and a colliding key yields `RecordAlreadyExists`, preserves the old value, and rolls back the earlier create. Check the personal Space is readable by the owner and denied to anonymous and unrelated Accounts. Verify public reads yield no private events.
- [x] Run the real adapter tests for two concurrent writers at version zero and at an existing head, multi-event success, exact conflicts including ahead-of-head, and a committed write whose response is discarded. Verify Cells recovers the original command result and a repeat leaves one event.
- [x] Launch an independent reader in an empty directory. Pass connection details and the fixture Account only. Compare the recovered path IDs, three rows and all six ordered events with the writer's observations.
- [x] Run typecheck, unit and Cucumber checks, existing browser/MCP/SQLite verification, and inspect the whole diff. Record evidence and gaps in [verification](../../verification.md). Commit implementation and evidence separately from this design and plan.
