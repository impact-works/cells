# Running Cells acceptance examples

The [shared Cucumber features](../../../../docs/adrs/0005-share-cucumber-features.md)
use the [application's I/O ports](../../../../docs/adrs/0004-isolate-io.md).
Use `features/` as the executable source and link the scenarios
from the iteration design and plan. The [Cucumber config](../../../../packages/acceptance/cucumber.mjs)
selects drivers, and the [World](../../../../packages/acceptance/support/world.ts) holds
state per scenario. Use the existing support before adding a driver or
fixture.

- The **default** profile runs business rules directly through the
  application with in-memory collaborators. Use it for fast feedback.
- The **MCP** profile calls the actual server through an MCP client. Use
  focused MCP tests for protocol-specific concerns such as elicitation.
- The **browser** profile drives the React UI with Playwright. Use targeted
  browser tests for behaviour such as two tabs or focus. Navigate directly
  for setup or to test a deep link. When testing a redirect or a link, use
  the actual affordance and assert where it takes the user.

Focus local runs on the example being changed. From the repo root with the
dependencies installed, try the existing “Someone previews a View but does not publish it” scenario.

```sh
npm test -- --name '^Someone previews a View but does not publish it$'
npm run test:mcp -- --name '^Someone previews a View but does not publish it$'
npm run build
npm run test:browser:scenarios -- --name '^Someone previews a View but does not publish it$'
```

The browser run needs Chromium and a current UI build. Before delivery, run
the applicable full suites from the iteration plan. Keep shared scenarios
runnable on the direct, MCP and browser drivers, as the ADR requires.
Run a separate real-boundary check when the claim depends on actual
storage, process restart or a provider. For example, an independent reader
of a publication fake can show what the application asked to publish.
Use a host check with fictional data to show that another application can
read the resulting AT Protocol records.
