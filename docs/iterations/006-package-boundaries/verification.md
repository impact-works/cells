# 006 · Package boundaries · Verification

See the [design](design.md), [plan](plan.md) and [package map](../../../packages/README.md).

The working tree included changes beyond `a183829`, including the rename to `publish-view.feature`. The first clean installation passed, but Playwright could not find its default Chromium executable. The [browser checks](../../development/verification.md#focused-runs) passed with Chromium 156 selected through `CELLS_CHROMIUM_EXECUTABLE`.

Before moving the features to the repository root, a clean run of `npm run verify -- full --archive` passed on Node 24.21.0 and Chromium 156.0.8078.4. The source snapshot included the working tree's packages, scripts, demo, landing page and build configuration (SHA-256 prefix `835b1c6073f793d5`). All 18 scenarios passed in memory, with SQLite, over MCP and in Chromium. The runner passed 5 checks, the unit command passed 79 and the browser suite passed 30. Installation, lint, typecheck, UI build, landing page and audit all passed.

After moving both files unchanged to [features](../../../features), all 18 scenarios passed again in memory, with SQLite, over MCP and in Chromium. Lint and the UI build passed. Selecting a file from the root ran the five private Table scenarios. Selecting the other file through the acceptance workspace ran the 13 publishing scenarios. A dry run confirmed the AT Protocol profile still selects only the five private Table scenarios.

## Package and command checks

From the root, `npm test --workspaces --if-present` passed in every workspace with a test script. The UI runs through the browser suite. The first trial of `npm test -- features/private-table.feature` ran both features because Cucumber merged its configured paths with the supplied path. Using Cucumber's default feature discovery fixed this. The command then ran just the five private Table scenarios.

With a temporary SQLite file, `npm start` served the built UI and returned an empty Organization list. After shutdown, `npm --silent run mcp` answered an initialization request on the same file.

A comparison with the original suite found all test names accounted for. The HTTP request checks now run in the HTTP package. The separate browser check still verifies that the host keeps the SQLite file out of the served assets. A workspace inspection found no dependency cycles or relative imports into another package's source.

## Live services

The [disposable reference PDS](../002-emmett-atproto/reproduce.md) ran with fictional Accounts on the first snapshot (`6361d91dd08c8188`, SHA-256 prefix). All three live tests, four storage checks and five private Table scenarios passed. Subsequent changes moved HTTP and MCP checks, adjusted the UI asset path and allowed Cucumber to select a single feature. The AT Protocol profile still selects the private Table feature.

Docker was unavailable, so the [Group Host and live Rooms demo](../../development/verification.md#rooms-in-ci) remain unverified.
