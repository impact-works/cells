# Acceptance tests

The [Cucumber features](../../features) at the repository root describe what someone can do in Cells. This package holds the [configuration](cucumber.mjs), [step definitions and drivers](support) that run them. The [World](support/world.ts) selects a driver for each scenario so the same example can run directly against the application, through MCP or in Chromium.

For every driver, set up `Given` steps directly through the application using the scenario’s own store and test doubles. Exercise the behaviour under test and observe its result through the selected interface. For example, a sign-in scenario can create the Account directly and start the browser signed out. A signup scenario must exercise signup itself.

Import `Given`, `When` and `Then` from [world.ts](support/world.ts). ESLint checks the import. TypeScript gives `Given` helpers a `SetupWorld` with `this.setup`. Use `this.driver` for actions and observations in `When` and `Then`. Run `npm run lint` and `npm run typecheck` to check both boundaries.

The browser or MCP host starts after the Givens, including the Background. It takes over the same SQLite file and public repository fixture. If a real interaction needs to stay open, such as a [publication preview](../../features/publish-view.feature#L31), start it in a `When`.

The MCP profile uses Streamable HTTP. Joining and Organization scenarios use a registered test client with a controlled callback. Isolated Table and publication fixtures supply the test Account over a private loopback connection with a fresh bearer token per process. Only the test launcher accepts that token.

The [browser](browser.test.ts) and [MCP](mcp.test.ts) tests cover details specific to each interface, such as keyboard focus and confirmation prompts.

For HTTP request validation and MCP tool schemas, see the [HTTP tests](../http/tests/requests.test.ts) and [MCP tests](../mcp/tests/tools.test.ts).

From the repository root, run `npm test` for the in-memory examples. See [verification](../../docs/development/verification.md) for SQLite, MCP, browser and live service checks.
