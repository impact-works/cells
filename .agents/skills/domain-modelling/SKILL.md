---
name: domain-modelling
description: Turn Cells behaviour examples into domain commands, events and aggregate changes. Use when a story introduces a domain rule, changes state or changes what an aggregate must keep consistent.
---

# Domain modelling

Start with one selected story and a concrete example from [BDD discovery](../bdd-discovery/SKILL.md). Check the [lexicon](../../../docs/lexicon.md) for terms. Trace the current rule from the [executable specifications](../../../features) through the [application code](../../../packages/application/src) and read the relevant [architecture decisions](../../../docs/adrs/README.md). Treat drafts as proposals. Use [ubiquitous language](../ubiquitous-language/SKILL.md) for names and identify the bounded context where the rule belongs. If a modelling choice changes the user-visible outcome, take that example back to discovery.

## Walk the change

1. **Command.** Name the request with a verb from the domain. Identify who can issue it, the target by stable identity and the inputs needed to decide. State which checks belong to the application, including authority, and which the aggregate enforces. The UI and MCP use the same [application command layer](../../../docs/adrs/0001-share-one-application-package.md).
2. **Aggregate.** Name the root and what its state must keep true after every accepted change. Start with the smallest boundary that can enforce those invariants in one consistent write. Identify the facts it must know to decide. Check whether two commands arriving together could each pass and together break the rule. If the rule spans several aggregates, work through what must be immediate and what can follow. Keep the coordination decision visible.
3. **Decision and event.** Given the current state and command, show the accepted change, rejection or no-op and what the caller learns. Name each event as a past-tense domain fact and include the data needed to evolve state and derive its read models. A rejected command or no-op emits no event claiming a change happened.
4. **State and observations.** Show relevant state before and after applying the event, including identities and relationships that survive. Follow the [Emmett decision](../../../docs/adrs/0003-use-emmett.md). The decision checks rules using the current state. Applying recorded events reconstructs state without rerunning command rules or external effects. Show what a query or projection exposes, what happens if it lags, and what confirms any separate external effect.

When changing an existing aggregate, walk an example using history already written. If the boundary or event shape changes, explain how old streams still load and what a new command does with that state. Where contention or retries matter, check the decision against the latest state and agree what a repeated command returns.

## Carry it into the iteration

Record the smallest useful model in the iteration design. Link the relevant scenario and capture the command, owner of each invariant, event, state change and observable result. Identify what changes in the existing model. Mark unresolved choices and the example that would settle them. Keep proposals on the story map. Update the lexicon for agreed terms and carry agreed rules into executable examples and code during implementation. Use [writing-adrs](../writing-adrs/SKILL.md) when an architectural decision needs a record.

Keep shared Gherkin in user language. For focused model checks, use prior events to set up state, submit a command, and check the resulting events or rejection. Verify the state after applying those events and test the projection when that is where the observable result appears. See the [worked unlink example](references/unlink-records.md) for a full pass through the model.

## References for modelling decisions

- Use [Eric Evans on domain concepts and responsibilities](references/evans-domain-model.md) when deciding what has identity, where a rule lives or what an event means.
- Use [Vaughn Vernon on aggregate design](references/vernon-aggregate-design.md) when a rule spans records, competing commands could break it or an aggregate grows too broad.
- Use [Greg Young and Memba on CQRS and event sourcing](references/young-cqrs-event-sourcing.md) when changing an event, stream or projection, or when a committed change has a separate external effect.
- Use [Alberto Brandolini on EventStorming](references/brandolini-eventstorming.md) when people need to work through a disputed sequence, policy or handoff together.
