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
