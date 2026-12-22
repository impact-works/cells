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

The implementation under review is `8fa6666`. See the [design](iterations/002-emmett-atproto/design.md) and [disposable PDS runbook](iterations/002-emmett-atproto/reproduce.md).

| Check | Result |
| --- | --- |
| Emmett 1.0.0-rc.2 contract | Read pinned declarations, in-memory implementation and both Cells adapters. Confirmed the required subset uses full replay, exact bigint versions, and Emmett's expected-version error. |
| AT Protocol contract and reference source | Reviewed the pinned [applyWrites lexicon](https://github.com/bluesky-social/atproto/blob/3cacbcf2f13de246d727586d9dd5f89976b14e0c/lexicons/com/atproto/space/applyWrites.json), [write handler](https://github.com/bluesky-social/atproto/blob/3cacbcf2f13de246d727586d9dd5f89976b14e0c/packages/pds/src/api/com/atproto/space/applyWrites.ts), [transactor](https://github.com/bluesky-social/atproto/blob/3cacbcf2f13de246d727586d9dd5f89976b14e0c/packages/pds/src/actor-store/space/transactor.ts), and [list handler](https://github.com/bluesky-social/atproto/blob/3cacbcf2f13de246d727586d9dd5f89976b14e0c/packages/pds/src/api/com/atproto/space/listRecords.ts). The source runs the batch in an actor-store transaction and throws `RecordAlreadyExists` on a duplicate create. The listing code reads a descending cursor range for the requested collection. This is source evidence. |
| Adapter red run | Managed scratch refused the test command before it started. The contract tests were written before adapter implementation. A failing test result and a subsequent passing result remain unobserved. |
| Live PDS, shared stores, four AT Protocol scenarios, and fresh-process replay | Managed scratch refused the bootstrap job before it started. No live server was provisioned and no XRPC was sent to a PDS. Atomic rollback, concurrent writers, private reads, lost replies, and the cold replay are unverified. |
| Regression, typecheck and lockfile installation | Managed scratch refused before dependency installation. These checks remain unverified. |
| Source review | Author review, with no delegated reviewer. `git diff --check fc0ee23 HEAD` passed. The existing Gherkin and application package had no diff. |

The preflight, red run request, live run request, and regression run request each ended with exit 125 and the same host message:

```text
pa-scratch refused: block use at or above 85%: /
```

The filesystem report showed 87% use on `/`. Resume with the [runbook](iterations/002-emmett-atproto/reproduce.md) once the managed wrapper admits a job. Record the exact PDS revision and test outputs before treating the storage experiment as proven.
