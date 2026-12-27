# Acceptance tests

The [Cucumber features](../../features) at the repository root describe what someone can do in Cells. This package holds the [configuration](cucumber.mjs), [step definitions and drivers](support) that run them. The [World](support/world.ts) selects a driver for each scenario so the same example can run directly against the application, through MCP or in Chromium.

The [browser](browser.test.ts) and [MCP](mcp.test.ts) tests cover details specific to each interface, such as keyboard focus and confirmation prompts.

For HTTP request validation and MCP tool schemas, see the [HTTP tests](../http/tests/requests.test.ts) and [MCP tests](../mcp/tests/tools.test.ts).

From the repository root, run `npm test` for the in-memory examples. See [verification](../../docs/development/verification.md) for SQLite, MCP, browser and live service checks.
