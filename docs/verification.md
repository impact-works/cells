# Verify Cells

Use Node.js 24 or later and npm. Run the full suite from the root of a clean checkout at the revision you want to review.

```sh
npm run verify
```

The full run installs locked dependencies with `npm ci`. It checks the runner, types, application unit tests, shared scenarios through the in-memory, SQLite, MCP and Chromium drivers, Chromium browser tests, the UI build, the landing page and the dependency audit. The landing-page test regenerates its offline previews.

Have a Playwright-compatible Chromium available for the full run or browser focus. For first-time browser setup, run `npm ci` and then `npx playwright install chromium`. If you already have a compatible executable, set `CELLS_CHROMIUM_EXECUTABLE` to its absolute path. The runner records the version returned by the launched browser.

## Focused runs

```sh
npm run verify -- browser
npm run verify -- scenarios
npm run verify -- typecheck
```

`browser` builds the UI once and runs both the browser scenarios and browser tests. `scenarios` runs the three non-browser drivers. The other focuses are `unit`, `build`, `landing`, `audit` and `runner`. Focused runs use the current dependencies, so run `npm ci` first if needed. The `runner` and `landing` focuses need only Node.js and npm.

For a source archive without Git metadata, supply the provenance when you run verification. Use an exact revision or an archive identifier a reviewer can trace.

```sh
npm run verify -- browser --archive "git archive from <full commit ID>"
```

The report attributes archive provenance to the caller. In a Git checkout it records HEAD and the initial working-tree status. A dirty checkout tests the files on disk, including local changes, so keep inputs unchanged during the run and share the relevant changes when asking someone to review a dirty run.

## Read the evidence

Open the `report.md` path printed at startup. Each run gets its own folder under `.verification/`. Set `CELLS_VERIFY_EVIDENCE` to another evidence parent directory when needed. The runner uses a fresh absolute `screens/` directory in that folder for `CELLS_SCREENSHOTS`.

The report records which commands passed, failed or were blocked, plus their exit codes when available. It links the raw combined output for each attempted command and every screenshot found under `screens/`. When the source includes the [visual review guide](visual-review.md), the run folder includes a copy for offline review. Share the whole folder to preserve the relative links.

Independent checks continue after a failure. Checks with a failed prerequisite are marked blocked. A completed verification exits with the first failing command’s nonzero code, or a nonzero runner code when it cannot start a command or establish provenance. The report updates as checks progress. After an abrupt termination, the last checkpoint, any available logs and the `screens/` directory remain in the run folder.

On hosts with a managed scratch workflow, follow the host instructions for disposable installs, builds and tests. Run from a checkout or source archive inside the admitted job and retain the run folder using the host’s supported evidence workflow.

## Iteration 002 · Emmett AT Protocol adapter

On 22 December 2026, both managed scratch jobs passed using clean archives of Cells commit `f2395eb477a87e2529a5581c30a05ca533bcc2cc` and Node.js v24.21.0. See the [design](iterations/002-emmett-atproto/design.md) and [disposable PDS runbook](iterations/002-emmett-atproto/reproduce.md).

| Check | Observed result |
| --- | --- |
| Live private Space | Three tests passed on published `@atproto/pds@0.7.2` and `@atproto/dev-env@0.10.2`, with one loopback PDS, one personal Space and one event repository. Verified duplicate-create rollback, denied anonymous and unrelated Account reads, absence from public reads and repo export, concurrent batches, stale and ahead-of-head rejection, and ordering over 53 events across pages. |
| Wildflower replay | The committed-reply-loss case recovered without duplication. A process started in an empty directory rediscovered the same Organization, Database, Table, Field and three row IDs from the PDS and replayed all six events in order. |
| Shared store and application checks | Four store tests and all four AT Protocol Cucumber scenarios passed. |
| Full Cells regression suite | `npm run verify` exited 0. It passed clean install, runner checks, typecheck, 40 unit tests, four scenarios each on memory, SQLite, MCP and Chromium, the UI build, 20 browser tests on Chromium 156.0.8078.4, landing-page checks and audit. |

The published packages match the versions at the upstream revision cited in the design. The live run used the published distributions. Byte equivalence to that source revision remains unverified.

The adapter contract tests were written before implementation. Managed scratch refused the initial pre-implementation test command with exit 125 at the root filesystem capacity threshold. The initial failing result was never observed. The later passing results above are from `f2395eb`.

The SQLite test hosts initially inherited `CELLS_STORAGE=atproto` and both targeted tests failed without Space connection details. With the SQLite backend set explicitly in those child processes, a fresh managed scratch install and UI build passed. Under the same ambient setting, `browser to MCP restart` and `MCP stdio reports startup failures by SQLite code without disclosing private values` both passed.

## Iteration 003 · Publish the Rooms View

On 23 December 2026, managed scratch verified clean archives of Cells commit `5da9f5b8b0bea4388c804a97cf93bf0857b9d39a` with Node.js v24.21.0. The browser was Chromium 156.0.8078.47. The [Group Host runbook](iterations/003-publish-the-rooms-view/reproduce.md) describes both the automated and interactive checks.

| Command | Observed result |
| --- | --- |
| `npm run verify -- --archive 5da9f5b8b0bea4388c804a97cf93bf0857b9d39a` | Exit 0. The clean install, verification runner, typecheck, 66 unit tests, four sets of 15 shared scenarios, UI build, 22 browser tests, landing-page checks and audit passed. Every shared driver ran all 11 publishing scenarios and the four private Table scenarios. |
| `npm run test:group-host` | Exit 0. Both tests passed on the pinned loopback Group Host 0.15.0 build at `538c4f5`. Cells over MCP accepted the review, and the independent reader returned three Rooms twice while Cells was stopped. A new Cells process rotated the refresh token and replayed the completed View without changing the public repository commit. Pottery studio appeared automatically, with all three original IDs preserved. A Tenant save left the public YAML and commit unchanged. Anonymous private reads were denied, the public collection list showed only the Lexicon and Rooms, and the CAR passed the private marker checks. |
| `npm run test:atproto` through the disposable 002 PDS runner | Exit 0. Three live adapter tests, seven store tests and all four private Table scenarios passed on the published `@atproto/dev-env@0.10.2` and `@atproto/pds@0.7.2` packages. |

The managed run saved the report, sanitized live logs and screenshots under `$BB_THREAD_STORAGE/003/5da9f5b8b0bea4388c804a97cf93bf0857b9d39a/`. The browser run is `2026-12-23T08-35-26-283Z-wHakKr`. It captured the summary, Published and Update pending at both 1440 × 900 and 390 × 844. The first captures showed the Grid view label wrapping at 390 px. The final captures show that label on one line, the confirmation actions visible and the fourth Room present during retry. See the [visual review guide](visual-review.md).

The live checks use fictional data and disposable loopback hosts. The browser suite uses a loopback repository fixture for delivery failures and the MCP confirmation is exercised with an SDK client. It verifies the server’s authorization and elicitation behavior within the design’s client trust assumption.

At `56002d6` the browser also recovered from two Escape presses while confirmation was pending. If status checks fail, the grid pauses editing and preserves drafts. A draft interrupted by a status failure or a change to Public needs an explicit save. The client can only act on changes it has observed. A concurrent publication can still occur between two status checks.

An additional manual verification used Chromium with the real seeded Group Host. The anonymous script produced three entries with Cells stopped, then four after a fresh grid process added Pottery studio and stopped. The original entries stayed byte-identical. In a separate SDK check using the loopback repository fixture, a late affirmative answer after the full 60-second timeout left the View private with zero public writes. The late reply generated a generic transport diagnostic. The walkthrough outputs are under `$BB_THREAD_STORAGE/003/56002d65acdf3648eefa35b89fe6de16f9235a74/grid/`.

## Iteration 004 · Rooms on a laptop

The [Ubuntu 24.04 run at 410c644](https://github.com/impact-works/cells/actions/runs/51460255104) passed Compose validation, typecheck, unit tests, both live Group Host tests and the Playwright demo. The browser opened the private Rooms grid directly as Matt, rejected a concurrent launcher and confirmed publication. The independent reader saw three Rooms, then four with the original IDs while Cells remained open. That run allowed removal of the Linux-only fixture. The [live runbook](iterations/003-publish-the-rooms-view/reproduce.md) describes the checks and ports.

During setup, the real PDS rejected the numeric service DID with HTTP 400. Using localhost for the proof audience and keeping the numeric loopback URL for HTTP fixed provisioning. The first local Group Host attempt failed during dependency loading before assertions ran. Local verification without Docker passed separately with `npm run verify`.

After review, interrupting a child during startup reproduced a stale lock. The same test passed with the operating system releasing the lock on exit. The browser check now waits for the fourth YAML entry because the previous Published status can remain visible between polls. The timing race was identified by inspection and did not fail in the first Ubuntu run.

Use the [Rooms workflow](../.github/workflows/rooms.yml) for subsequent revisions. The Apple Silicon image emulation and interactive [Mac walkthrough](../README.md#publish-the-rooms-view-on-your-laptop) remain for Matt to verify.
