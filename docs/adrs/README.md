# Architecture decision records

The founder accepted these decisions. Check [verification](../verification.md) separately for implementation evidence. See also the [product decisions](../DECISIONS.md#design-choices) and [story map](../story-maps/from-source-to-shared-data.md).

| ADR | Decision |
| --- | --- |
| [0001 · Shared application](0001-share-one-application-package.md) | Expose every UI capability through MCP using the same application package. |
| [0002 · TypeScript](0002-use-typescript.md) | Use TypeScript for the application, adapters and front end. |
| [0003 · Emmett](0003-use-emmett.md) | Use CQRS and event sourcing. Derive read models from accepted events. |
| [0004 · Ports and adapters](0004-isolate-io.md) | Let the application define its I/O needs and run with in-memory fakes. |
| [0005 · Shared Cucumber features](0005-share-cucumber-features.md) | Run scenarios directly by default, through MCP or in the UI with Playwright. |
| [0006 · React](0006-use-react.md) | Reuse front-end components across user-defined Tables. |
| [0007 · Private event storage](0007-organization-event-storage.md) | Hosted Cells writes separate Database and Publication streams as the Organization, in its own repository in one private Space. |

Use the [writing-adrs skill](../../.agents/skills/writing-adrs/SKILL.md) to add or supersede a decision. Preserve the reasoning and link replacements in both directions.
