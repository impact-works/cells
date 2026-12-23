# Architecture decision records

These records capture the founder’s architecture choices for Cells. Acceptance records a decision. Implementation and verification are separate. The [product decisions](../DECISIONS.md#design-choices) include the commitment to AT Protocol Spaces. The [story map](../story-maps/from-source-to-shared-data.md) describes the first iteration.

| ADR | Status | Decision |
| --- | --- | --- |
| [0001 · Share one application package across the UI and MCP](0001-share-one-application-package.md) | accepted | MCP exposes every application capability available in the UI through the same application package. |
| [0002 · Use TypeScript across Cells](0002-use-typescript.md) | accepted | Write the application, its adapters and the front end in TypeScript. |
| [0003 · Use Emmett for CQRS and event sourcing](0003-use-emmett.md) | accepted | Record accepted changes as events and derive read models from them. |
| [0004 · Isolate I/O with ports and adapters](0004-isolate-io.md) | accepted | The application defines its I/O needs and can run with in-memory fakes. |
| [0005 · Run the same Cucumber features through three interfaces](0005-share-cucumber-features.md) | accepted | Exercise behaviour directly by default and run the same scenarios through MCP or through the UI with Playwright. |
| [0006 · Build the front end with reusable React components](0006-use-react.md) | accepted | Compose the front end from React components that can serve different user-defined Tables. |
| [0007 · Keep Database and Publication history in the Organization’s private Space](0007-organization-event-storage.md) | accepted | For hosted Cells, write separate Database and Publication event streams as the Organization in its own repository in one private Space. |

Use the [writing-adrs skill](../../.agents/skills/writing-adrs/SKILL.md) to add or supersede a decision. Keep the original reasoning and link any replacement in both directions.
