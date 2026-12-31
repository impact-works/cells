# Developing Cells

- [Run Cells locally](running.md) with or without seed data.
- Find where to change a rule or add a test in the [package map](../../packages/README.md). The [architecture decisions](../adrs/README.md) explain why the packages fit together this way.
- Use the [verification guide](verification.md) to run the tests and read the results. For UI changes, [review the screenshots](visual-review.md) at desktop and narrow widths.
- Browse the [iteration ledger](../iterations/README.md) to see what changed in each iteration.
- Explore [React component ideas](react-components.md) for a linked-record picker that could work across Tables. The library choice is still open.

## Backwards compatibility

Cells is in development. Until the first deployment, treat local development data as disposable. Make breaking changes to interfaces, storage and event formats freely. Update callers, tests and examples together. Remove obsolete interfaces and readers for discarded formats. Start fresh with seed data when a format changes. Revisit this policy before the first deployment.

The [event replay requirement](../adrs/0003-use-emmett.md) applies to history we retain. Cells must reopen its own data after a restart and rebuild projections without repeating external effects. Earlier development iterations need no migration or compatibility layer.

## When would we revisit Dynamic Consistency Boundaries?

Cells hasn’t adopted [Dynamic Consistency Boundaries (DCB)](../reference/event-sourcing/dynamic-consistency-boundaries.md). [One host](../iterations/005-edit-a-cell/design.md#one-host-per-demo) serialises writes per Organization. Revisit DCB if several hosts need to accept writes that affect the same decision across streams.

In the [Rooms example](../iterations/005-edit-a-cell/design.md#when-publication-and-editing-overlap), Sarah previews the Default View for first publication. If Matt saves North Gallery in place of Gallery before she approves, Sarah needs a fresh preview even though the Room count hasn’t changed. Adding a Tenant in the same Database leaves her preview valid. If Sarah approves first, Matt’s edit can go public because approval covers future Names.

[Database and Publication have separate Emmett streams](../adrs/0007-organization-event-storage.md). Checking only the Publication version would miss Matt’s edit. With DCB, the store would need to check for new `RecordAdded` and `CellEdited` events for Rooms and any `ViewMadePublic` for that View in the same operation that records approval.
