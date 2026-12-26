# Verify Cells

Use Node.js 24 or later and npm in a clean checkout. For first-time browser setup, run `npm ci` and `npx playwright install chromium`, or point `CELLS_CHROMIUM_EXECUTABLE` at a compatible browser’s absolute path.

From the repository root, run the full suite with

```sh
npm run verify
```

This runs `npm ci` and all checks below. Live AT Protocol and Group Host tests have separate runbooks. For Docker checks on a host without Docker, use [Rooms in CI](#rooms-in-ci).

## Focused runs

Pass one focus, for example `npm run verify -- browser`. Focused runs use installed dependencies. Run `npm ci` first if needed. Only `runner` and `landing` need just Node.js and npm.

| Focus | Checks |
| --- | --- |
| `runner` | Verification runner tests |
| `lint` | ESLint for JavaScript and TypeScript, including TSX (`npm run lint`) |
| `typecheck`, `unit`, `build` | TypeScript, application tests or UI build respectively |
| `scenarios` | Shared examples on memory (`npm test`), SQLite (`npm run test:direct:file`) and MCP (`npm run test:mcp`) |
| `browser` | One UI build, Chromium version, shared examples and browser tests |
| `landing` | Landing page tests and offline preview regeneration |
| `audit` | Dependency audit |

The runner records Git HEAD and initial working-tree status. It tests files on disk. Keep them unchanged during the run and share local changes with reviewers. For an archive without Git metadata, supply a traceable revision or archive ID. The report attributes it to the caller.

```sh
npm run verify -- browser --archive "git archive from <full commit ID>"
```

## Rooms in CI

The [Rooms demo workflow](../.github/workflows/rooms.yml) runs the [live Group Host and Playwright demo checks](iterations/003-publish-the-rooms-view/reproduce.md) on Ubuntu with Docker Compose. Pull requests run it automatically. To test before opening a pull request, use a branch already pushed to GitHub. Local edits are excluded.

From the Cells checkout, confirm the remote branch points to the commit you want to test. Then dispatch the workflow with the GitHub CLI.

```sh
branch=$(git branch --show-current)
sha=$(git rev-parse HEAD)
if [ "$(git ls-remote origin "refs/heads/$branch" | cut -f1)" = "$sha" ]; then
  gh workflow run rooms.yml --ref "$branch"
else
  echo "Cannot confirm $branch at $sha on origin. No run started."
fi
```

Find the new run by commit and start time. If it has yet to appear, repeat only the lookup.

```sh
gh run list --workflow rooms.yml --event workflow_dispatch --branch "$branch" --commit "$sha" \
  --json databaseId,createdAt,headSha,status,conclusion,url
```

Use `gh run watch RUN_ID --exit-status` with the returned `databaseId`. Record the run URL and commit with the result. Check that both `npm run test:group-host` and `npm run test:demo` passed. For failures, inspect `gh run view RUN_ID --log-failed`.

## Read the evidence

Open the `report.md` path printed at startup. Each run gets a directory under `.verification/` or `CELLS_VERIFY_EVIDENCE`. The runner sets `CELLS_SCREENSHOTS` to its absolute `screens/` path. Share the whole run directory to keep links to combined logs, screenshots and the [visual review guide](visual-review.md) intact. The guide is copied when present.

The report updates after each check with status and available exit codes. Independent checks continue after a failure. Dependants are blocked. The runner returns the first failing command’s exit code or a nonzero code for launch or provenance errors. After interruption, inspect the last checkpoint, logs and screenshots.

On managed hosts, run installs, builds and tests inside the admitted scratch job using a checkout or archive. Retain evidence through the host’s supported workflow.

## Iteration 002 · Emmett AT Protocol adapter

**22 December 2026.** Both managed scratch jobs passed on clean archives of `f2395eb477a87e2529a5581c30a05ca533bcc2cc` with Node.js v24.21.0. See the [design](iterations/002-emmett-atproto/design.md) and [PDS runbook](iterations/002-emmett-atproto/reproduce.md).

| Check | Observed result |
| --- | --- |
| Live Space | Three tests passed on one loopback PDS, personal Space and event repository. Verified duplicate-create rollback, denied anonymous and unrelated Account reads, absence from public reads and repo export, concurrent batches, stale and ahead-of-head rejection, and ordering across pages of 53 events. |
| Wildflower replay | A lost reply after commit caused no duplicate. From an empty directory, a new process rediscovered the Organization, Database, Table, Field and three row IDs and replayed six events in order. |
| Shared checks | Four store tests and four AT Protocol scenarios passed. |
| `npm run verify` | Exit 0. Clean install, runner, types, 40 unit tests, four scenarios per driver, build, 20 browser tests on Chromium 156.0.8078.4, landing and audit passed. |

Published `@atproto/pds@0.7.2` and `@atproto/dev-env@0.10.2` matched the design’s upstream versions. Byte equivalence remains unverified.

Contract tests preceded implementation. Scratch refused the first run at the root filesystem capacity threshold (exit 125), so the initial failure was unobserved.

Two SQLite tests initially inherited `CELLS_STORAGE=atproto` and failed for missing connection details. After selecting SQLite explicitly in the children, a fresh scratch install and UI build passed. Under the same ambient setting, both `browser to MCP restart` and `MCP stdio reports startup failures by SQLite code without disclosing private values` passed.

## Iteration 003 · Publish the Rooms View

**23 December 2026.** Managed scratch verified clean archives of `5da9f5b8b0bea4388c804a97cf93bf0857b9d39a` with Node.js v24.21.0 and Chromium 156.0.8078.47. All three commands exited 0. See the [Group Host runbook](iterations/003-publish-the-rooms-view/reproduce.md).

| Command | Observed result |
| --- | --- |
| `npm run verify -- --archive 5da9f5b8b0bea4388c804a97cf93bf0857b9d39a` | Clean install, runner, types, 66 unit tests, build, 22 browser tests, landing and audit passed. All four drivers passed 11 publishing and four private Table scenarios each. |
| `npm run test:group-host` | Both tests passed on loopback Group Host 0.15.0 at `538c4f5`. After MCP approval, the reader returned three Rooms twice with Cells stopped. Restart rotated the refresh token and replayed the View without changing the public commit. Pottery studio appeared automatically with all original IDs intact. A Tenant save changed neither YAML nor commit. Anonymous private reads failed. Public collections contained only the Lexicon and Rooms. The CAR passed private marker checks. |
| `npm run test:atproto` | The disposable 002 runner passed three live adapter tests, seven store tests and four private Table scenarios on the published packages above. |

Evidence under `$BB_THREAD_STORAGE/003/5da9f5b8b0bea4388c804a97cf93bf0857b9d39a/` includes the report, sanitised logs and browser run `2026-12-23T08-35-26-283Z-wHakKr`. Captures cover summary, Published and Update pending at 1440 × 900 and 390 × 844. At 390 px the Grid view label initially wrapped. Final captures show it on one line, visible confirmation actions and the fourth Room during retry.

Live tests used fictional data and disposable loopback hosts. Browser failures used a repository fixture. SDK checks cover server authorisation and elicitation under the design’s client trust assumption.

At `56002d6` the browser recovered from two Escape presses during confirmation. In that version, failed status checks paused editing and preserved drafts. A status failure or observed switch to Public required an explicit save. Publication could still occur between polls.

A manual Chromium check with seeded Group Host returned three YAML entries with Cells stopped, then four after a fresh grid process added Pottery studio and stopped. The first three stayed byte-identical. With the repository fixture, an SDK approval after the 60-second timeout left the View private with zero public writes and a generic transport diagnostic. Outputs are under `$BB_THREAD_STORAGE/003/56002d65acdf3648eefa35b89fe6de16f9235a74/grid/`.

## Iteration 004 · Rooms on a laptop

The [Ubuntu 24.04 run at 410c644](https://github.com/impact-works/cells/actions/runs/51460255104) passed Compose validation, typecheck, unit tests, both live Group Host tests and the Playwright demo. Matt opened the private Rooms grid directly, a second launch failed and publication succeeded. With Cells open the reader saw three Rooms, then four with original IDs intact. This allowed removal of the Linux-only fixture. See the [live runbook](iterations/003-publish-the-rooms-view/reproduce.md).

- The real PDS rejected the numeric service DID (HTTP 400). Using localhost for the proof audience and numeric loopback for HTTP fixed provisioning.
- The first local Group Host attempt failed loading dependencies before assertions. Local `npm run verify` passed separately without Docker.
- Interrupting startup reproduced a stale lock. The test passed with the OS releasing the lock on exit.
- The browser now waits for the fourth YAML entry because Published can persist between polls. Inspection revealed the race. The first Ubuntu run passed.

Use the [Rooms workflow](../.github/workflows/rooms.yml) for later revisions. Apple Silicon emulation and the [Mac walkthrough](../README.md#publish-the-rooms-view-on-your-laptop) remain for Matt to verify.

## Iteration 005 · Edit a Cell

See the [design](iterations/005-edit-a-cell/design.md) and [plan](iterations/005-edit-a-cell/plan.md). A clean archive of `92348e3` passed `npm run verify` on Node 24.21 and Chromium 156. All 18 scenarios passed in memory, with SQLite, through MCP and in Chromium. The 76 unit checks and 31 focused browser checks passed. The build, typecheck, runner, landing page and audit passed. npm reported zero vulnerabilities and warned about deprecated prebuild-install and undeclared script approvals for esbuild and sqlite3.

The browser used fictional data, SQLite and a loopback public repository fixture. The independent reader ran against that repository.

### Could typing in a private Table become public unexpectedly?

**Earlier experiment.** With Gallery in private Rooms, we delayed status responses in one tab, typed a draft there, published in another tab and clicked away in the original tab. The reader showed the edited text. Delaying the edit request itself until after approval also reproduced this result. The browser test at the time saw HTTP 200 when it expected 412.

At `92348e3`, with the privacy check inside the host’s write queue, the first experiment kept Gallery public and the text in the editor. The delayed request received 412. Explicitly choosing **Save Name** after seeing Public saved the edit. The application checks also covered an already accepted edit retried after publication.

**Revised 005 decision.** [Approval covers future Names](iterations/005-edit-a-cell/design.md#when-publication-and-editing-overlap). The revised [browser checks](../tests/browser.test.ts) reproduced the earlier 412 and the draft held open on blur. After the change, the delayed save returned 200. With Public visible or status checks failing, clicking away saved once. In each case the independent YAML reader saw the new Name under the original ID. The two tabs used the same demo administrator. The [application checks](../tests/application.test.ts) verified that an edit accepted before first approval still expired the preview and that retrying a private edit after publication preserved a later correction.

A separate Chromium replay held the toolbar at Private while another tab published Rooms. After a lost save reply, the editor offered **Retry save** even though YAML already showed Galerie du Nord. Retrying after a later correction preserved 北 Gallery in both the reopened grid and YAML. An obsolete conditional request returned HTTP 400 and an MCP tool error, leaving the Name unchanged.

### Can a retry undo a later correction?

Reopen Rooms after changing Metal studio to Metal workshop. The grid and YAML showed the correction under the same IDs with the other two Rooms unchanged. Hold the next edit’s reply after commit, make a different correction in another tab, drop the first reply and retry. Both the reloaded grid and YAML retained the later Unicode text. At 390 px, adding a fourth Room and cancelling the typing left one extra blank Room in YAML. The unsubmitted text stayed out.

The [shared scenarios](../tests/features/publish-rooms.feature) include two corrections during a publication outage. That example passed on its first complete run. It stays because it checks that the independent reader catches up to the last edit under the original ID after an outage. The application retry test separately counts accepted events and checks conflicting reuse.

### Live boundary

The [Group Host and Compose demo tests](iterations/003-publish-the-rooms-view/reproduce.md) still need a run on the pinned image, including the new Rooms update scope, stale swap rejection and same-ID readback. Run [Rooms in CI](#rooms-in-ci) on the pushed branch or pull request. Use a fresh demo grant and one Cells host per demo.
