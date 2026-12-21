# Run the same Cucumber features through three interfaces

## Status

accepted

## Context

An application test can prove that a new Kid is linked to a Season while missing a broken MCP tool or browser editor. Three independent feature suites could drift on what counts as a successful Link.

## Decision

Keep one set of Cucumber features in user language. Run them by default against the [application package](0001-share-one-application-package.md) with [in-memory fakes](0004-isolate-io.md). The same scenarios must also run through an MCP client calling the actual server or through [Playwright](https://playwright.dev/docs/locators) driving the React front end.

Select a driver for the run. A step such as “Colleen links Sam to the 2026–2027 Season” stays the same. Each driver performs the action and observes the resulting Link through its selected interface. For publication, an independent reader checks what the fake received. Verifying that the 606 website can consume real AT Protocol records requires a separate check against a real host with fictional data.

## Consequences

**Easier**

- Fast feedback on a rule and checks of the full interface share one definition of success.
- Missing MCP capabilities are visible when a driver cannot perform a step.

**Harder**

- [Cucumber’s World](https://github.com/cucumber/cucumber-js/blob/main/docs/support_files/world.md) isolates scenario variables. We must also isolate server state, browser sessions and backing adapters between scenarios.
- Three drivers need maintenance and reliable ways to wait for observable results. Browser runs cost more than direct calls.
- Focus handling and protocol message formats need separate interface tests. Encoding them in shared features would tie the scenario to a single interface.
