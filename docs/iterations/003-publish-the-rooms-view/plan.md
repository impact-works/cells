# Iteration 003 · Publish the Rooms View implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Matt makes Rooms public once. Another application can regenerate stable YAML while Cells is offline and pick up new Rooms automatically.

**Architecture:** Separate the Organization access boundary, Database stream and per-View Publishing stream. An Emmett consumer delivers approved revisions from private history to the same Organization’s public repository and sends a command after anonymous verification.

**Tech Stack:** Node.js 24+, TypeScript, Emmett 1.0.0-rc.2, React, MCP SDK 1.32.3, Cucumber, Playwright and a pinned local reference Group Host.

**Spec:** [Iteration design](design.md)

**Iteration:** [606 stories](../../story-maps/from-source-to-shared-data.md#003--publish-the-rooms-view) and [11 examples](../../../tests/features/publish-rooms.feature). The builder owns fixture setup, scheduling, key encoding and retry timing. Leave handover, other Fields, editing, private View projections, unpublishing, migration, external publication and site automation for later.

## Global Constraints

- Fictional NCLT only. Preconfigure one administrator and one destination by full path, never by label. Use one host at a time. No external writes, real credentials or personal data. Bind fixture servers to loopback.
- [ADR 0007](../../adrs/0007-organization-event-storage.md) governs storage. Separate durable credentials from disposable checkpoints. No redirection to personal repositories. Preserve the four private Table scenarios and the 002 adapter contract.
- Use the same application through React and MCP. A host-bound Account, full ancestry and authority checks precede every private result, including retries. Keep RecordPublication internal. Distinguish a private save from public progress.
- Start each behaviour with a failing assertion. Record red, green, command and revision in task evidence. In managed scratch copy source including pending task edits, install with npm ci, use CELLS_CHROMIUM_EXECUTABLE=/usr/bin/google-chrome where available. Keep credentials and raw OAuth output out of evidence. Commit only owned paths on the iteration branch.

## Review Focus

- Verify the real host early. Wrong repository, grants lost on restart and a public event or Tenant leak all invalidate the demonstration.
- Check duplicate IDs across sibling Databases, changed previews, stale completions, racing saves, partial public output, lost replies and restart without checkpoints. No public work from pure replay.
- Check the same summary and actual affirmative MCP answers, including a client with no form support. Verify stable YAML strings and IDs independently of Cells.

---

### Task 1: Prove both repositories on one disposable Group Host

**Acceptance:** Demonstrate private create-only appends and public schema and Room writes under one group DID with a scoped member grant. Prove the result with anonymous reads and a refreshed session across a fresh process. This is a technical prerequisite for the three 606 stories.

**Files:** Create `scripts/group-host-local.mjs`, `tests/group-host-live.test.ts`, `packages/local/src/group-host.ts` and `docs/iterations/003-publish-the-rooms-view/reproduce.md`. Add focused fixture helpers under `tests/support/` or `scripts/` as needed. Update the local package, root scripts and lockfile for required dependencies.

**Interfaces:** Use `openAtprotoEventStore(options)` from 002. Supply `openGroupHost(configPath: string)` returning a Promise of `{ atproto: AtprotoEventStoreOptions, publicFetch: typeof fetch }`. The private options carry the Group Host origin and DID. Use publicFetch for authorised public writes only. Document how to provision the config and restart with it. Public reads use anonymous fetch.

- [x] Write the live test first. Assert a denied anonymous private read, recovered private event, same-version conflict, correct public schema and a Room with only $type and name, with no private markers in the public repo.
- [x] Run `npm run test:group-host` against a fresh fixture. Identify the first missing capability. Distinguish a setup failure from a failing assertion.
- [x] Pin the Group Host revision or release and provision a throwaway group, restricted Space and member-approved grant. Disable external discovery. Use its supported OAuth and proof flow. Restrict credential files to their owner and rotate the session on refresh.
- [x] Run `npm run test:group-host` again and `npm run typecheck`. Check a second process can use the refreshed credentials for both operations. Save a reproducible recipe. Report any failed live operation before considering a change to the architecture.
- [x] Commit the fixture, host adapter, tests and runbook together.

### Task 2: Reopen the private Table from separate streams

**Acceptance:** All four [private Table scenarios](../../../tests/features/private-table.feature) still pass. New Databases start their own streams, and reopening a legacy mixed stream gives a clear fresh-store instruction without modifying it.

**Files:** Change `packages/application/src/{store,organization,index,queries}.ts`, create `database.ts` there, adapt `packages/local/src/{index,memory,sqlite,atproto}.ts` and tests in `tests/{store,application,atproto-live}.test.ts`. Adjust dependent test helpers and launch diagnostics where needed.

**Interfaces:** Retain the existing Cells command and query signatures. Provide a stream store with `read(stream: string)` returning a Promise of `{version: bigint, events: CellsEvent[]}`, `append(stream: string, expectedVersion: bigint, event: CellsEvent): Promise<void>` and `listStreams(prefix: string): Promise<string[]>`. Export stream naming helpers scoped by parent IDs and a Table read that supplies its last relevant Database position. Leave room in CellsEvent for the two Publishing events. Keep group fixture identity in the host and support preconfigured Organization access.

- [x] Extend store and application tests with two Databases, duplicate child IDs, an unauthorised retry, a lost Table reply and an old mixed stream. Assert that only OrganizationCreated remains in the local Organization stream. Assert a Tenant addition leaves the Rooms revision unchanged.
- [x] Run `npm run unit`. Observe the old mixed history or incorrect revision before changing production code.
- [x] Move DatabaseCreated, TableCreated and RecordAdded to Database streams. Retain the initiating Account and stable Field IDs. Discover Databases from committed streams. Serialise creation checks per Organization and retain exact-version retries with authorised readback. Preserve memory, SQLite and AT Protocol discovery and fail clearly on legacy data.
- [x] Run `npm run typecheck && npm run unit && npm run verify -- scenarios` and the [002 runbook](../002-emmett-atproto/reproduce.md). Check IDs after restart and denied versus missing responses. Update the live history assertion for the split while preserving every original fact.
- [x] Commit this change independently of publishing.

### Task 3: Publish and update Rooms for an anonymous YAML reader

**Acceptance:** Exercise all 11 examples directly, including a blocked first delivery, an empty View, cancellation, stale approval, Colleen, a repeated request, the fourth Room, an unrelated Tenant, restart and equal Names.

**Files:** Move `publish-rooms.feature` to `tests/features/publish-rooms.feature` and update links. Add `tests/support/publishing.ts`, `tests/publishing.test.ts`, `packages/application/src/publishing.ts`, `packages/local/src/{delivery,public-repo}.ts` and `scripts/rooms-yaml.mjs`. Wire `cucumber.mjs`, direct driver, world, application and host entry points, packages and lockfile. Extend Emmett adapter only as needed. Keep other drivers compilable pending Task 4.

**Interfaces:** Build on Task 2 store and Task 1 fetches. Use `PreviewPublication` and `GetPublicationStatus` by TablePath. `PublishView` takes a reviewed path, Field ID and revision from the preview. Return a fresh summary for stale approval. Scope the destination in trusted configuration. Keep `RecordPublication` restricted to the consumer. Expose progress as Private, Publishing, Published or Update pending with a separate retry indication. Run `node scripts/rooms-yaml.mjs <origin> <did> <collection>` without Cells credentials.

- [x] Write direct scenario steps and focused history tests. Run `npm test -- tests/features/publish-rooms.feature` and focused Node tests. The first run reached the missing preview in nine scenarios. See the evidence gap below.
- [x] Implement the per-View decisions, status and summary. Verify one ViewMadePublic per View. Only a verified, advancing, relevant revision yields PublicationCompleted. Check initial and subsequent revisions, duplicate replies, future and stale completions, approved Field and destination binding.
- [x] Implement the Emmett consumer with ordered catch-up, automatic bounded retry, single delivery per View and safe recovery. Test lost replies, a new Room during delivery, restart with empty checkpoints, wrong public content and pure replay. Supply isolated fake I/O for scenarios, including controlled failure and anonymous reads.
- [x] Publish the Lexicon and stable records, then verify them anonymously. Exercise the separate reader over paged HTTP. Assert deterministic YAML ordered by opaque key, duplicate Names with distinct IDs, 007 and Studio: North as strings, empty list, invalid schema and incomplete reads.
- [x] Run `npm run typecheck && npm run unit && npm test && npm run test:direct:file`. Verify all 15 examples on each direct backend with the independent reader. Keep the 002 personal PDS profile scoped to its private contract.
- [x] Commit the application, delivery, reader and direct examples.

### Task 4: Publish through the grid and MCP and demonstrate the real handoff

**Acceptance:** All 11 publishing scenarios run through both other interfaces. The real local NCLT demonstration returns three Rooms with Cells stopped, then four once each after restart. The first three IDs remain identical. Tenants and history remain private.

**Files:** Change `packages/local/src/{mcp,stdio,http,http-server,index}.ts`, `packages/ui/src/{Database,Grid}.tsx`, `packages/ui/src/{client.ts,styles.css}`, add a reusable publication control, extend `tests/{mcp,browser,group-host-live}.test.ts`, `tests/support/{browser,mcp,publishing,world}.ts`, fixture scripts, `docs/visual-review.md`, `docs/verification.md` and the 003 runbook.

**Interfaces:** Use Task 3 preview, status and PublishView in both adapters. MCP publish accepts only the path and elicits a fresh confirmation. Configure the host with the Task 1 session and fixed Organization and View identities. Reuse the same independent YAML CLI.

- [x] Drive the shared scenarios over stdio and Chromium and observe the missing controls. Add focused tests for refused, missing, interrupted and forged approvals, unsupported clients, a stale preview, retries, denial clearing private data and public progress.
- [x] Implement form elicitation with no preselected approval and fallback directions. Use the exact summary and workflow in the design. Add the grid summary, persistent Public indicator, progress and automatic refresh. Keep the private demo functional without publishing configured.
- [x] Run `npm run test:mcp && npm run test:browser`. Inspect desktop and 390px summary, Public indicator and pending screenshots. Save them on the first clean run.
- [x] Extend `npm run test:group-host` to exercise the design’s Try it sequence, including a forced refresh in a fresh process, replay and independent reader with Cells stopped. Inspect public output for leaks. Document a reproducible demo.
- [x] Run `npm run verify`, the live Group Host workflow and 002 verification from clean inputs. Record exact evidence and gaps in verification docs. Commit only this task’s changes.

## Verification and evidence gap

The [verification record](../../verification.md#iteration-003--publish-the-rooms-view) describes the completed checks. We did not observe each rule fail independently before implementing it. In Task 3, nine scenarios stopped at the missing preview and two stopped on incorrect step arguments. In Task 4 the initial runs stopped on missing host setup or tools. Later passing checks cover the remaining steps. Focused failing tests reproduced the access, delivery and browser issues found during review.
