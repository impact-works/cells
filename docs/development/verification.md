# Verify Cells

Use Node.js 24 or later and npm in a clean checkout. For first-time browser setup, run `npm ci` and `npx playwright install chromium`, or point `CELLS_CHROMIUM_EXECUTABLE` at a compatible browser’s absolute path.

From the repository root, run the full suite with

```sh
npm run verify
```

This runs `npm ci` and the checks in [Focused runs](#focused-runs). The [live PDS tests](../iterations/002-emmett-atproto/reproduce.md) and [local service checks](#local-services-and-ci) run separately.

## Focused runs

Pass one focus, for example `npm run verify -- browser`. Focused runs use installed dependencies. Run `npm ci` first if needed. Only `runner` and `landing` need just Node.js and npm.

| Focus | Checks |
| --- | --- |
| `runner` | Verification runner tests |
| `lint` | ESLint for JavaScript and TypeScript, including TSX (`npm run lint`) |
| `typecheck`, `unit`, `build` | TypeScript, package and integration tests or UI build respectively |
| `scenarios` | Shared examples on memory (`npm test`), SQLite (`npm run test:direct:file`) and MCP (`npm run test:mcp`) |
| `browser` | One UI build, Chromium version, shared examples and browser tests |
| `landing` | Landing page tests and offline preview regeneration |
| `audit` | Dependency audit |

The runner records Git HEAD and initial working-tree status. It tests files on disk. Keep them unchanged during the run and share local changes with reviewers. For an archive without Git metadata, supply a traceable revision or archive ID. The report attributes it to the caller.

```sh
npm run verify -- browser --archive "git archive from <full commit ID>"
```

See the [package map](../../packages/README.md) for test ownership. Run a single package’s tests with `npm test --workspace @cells/application`, for example. The [acceptance workspace](../../packages/acceptance/README.md) runs Cucumber from the repository root. Use `npm test -- features/private-table.feature` to run just the [private Table examples](../../features/private-table.feature).

## Local services and CI

The [Cells workflow](../../.github/workflows/cells.yml) runs on pull requests and pushes to main. It starts root Compose on Ubuntu with an isolated project name, installs dependencies, checks lint, types and units, builds the UI, exercises the live services and runs the shared scenarios and browser tests. It removes the test volumes on exit. Look up a branch with `gh run list --workflow cells.yml --branch BRANCH`.

To run `npm run test:services` locally, use a disposable [local service stack](running.md), install Playwright Chromium and build the UI. Leave port 4175 free for the shared browser and MCP server. Unset `CELLS_ORIGIN` for these loopback checks. The tests use temporary operator directories but create real fictional identities, Groups and mail on these services. CI sets `CELLS_TEST_PROJECT` to restart its own Compose services. Leave this unset locally.

## Read the evidence

Open the `report.md` path printed at startup. Each run gets a directory under `.verification/` or `CELLS_VERIFY_EVIDENCE`. The runner sets `CELLS_SCREENSHOTS` to its absolute `screens/` path. Share the whole run directory to keep links to combined logs, screenshots and the [visual review guide](visual-review.md) intact. The guide is copied when present.

The report updates after each check with status and available exit codes. Independent checks continue after a failure. Dependants are blocked. The runner returns the first failing command’s exit code or a nonzero code for launch or provenance errors. After interruption, inspect the last checkpoint, logs and screenshots.

On managed hosts, run installs, builds and tests inside the admitted scratch job using a checkout or archive. Retain evidence through the host’s supported workflow.

## Record iteration results

Keep the results in `verification.md` beside the iteration’s design and plan. Record the revision, what you ran, what you observed and what remains unverified. Link to the CI run or retained evidence.

- [002 · Emmett AT Protocol adapter](../iterations/002-emmett-atproto/verification.md)
- [003 · Publish the Rooms View](../iterations/003-publish-the-rooms-view/verification.md)
- [004 · Rooms on a laptop](../iterations/004-local-atproto/verification.md)
- [005 · Edit a Cell](../iterations/005-edit-a-cell/verification.md)
- [006 · Package boundaries](../iterations/006-package-boundaries/verification.md)
- [007 · Join Cells locally](../iterations/007-join-cells-locally/verification.md)
- [008 · Create an Organization locally](../iterations/008-create-an-organization-locally/verification.md)
- [009 · One Cells application](../iterations/009-one-cells-application/verification.md)
- [010 · Connect an assistant over HTTP](../iterations/010-connect-an-assistant-over-http/verification.md)
