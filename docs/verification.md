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
