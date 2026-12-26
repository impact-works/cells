# Dynamic Consistency Boundaries (DCB)

**When to revisit** — If multiple Cells hosts need to coordinate a decision that depends on more than one event stream.

## What could change the decision?

In the [Rooms example](../iterations/005-edit-a-cell/design.md#when-publication-and-editing-overlap), Sarah previews the View for first publication. Matt changes Gallery to North Gallery before Sarah approves. The Room count stays the same, but Sarah needs a fresh preview. Adding a Tenant in the same Database would leave her preview valid.

The [DCB pattern](https://dcb.events/) lets each decision define which events matter. For the Rooms preview, a query could select `RecordAdded` and `CellEdited` events tagged with the Rooms Table identity, plus any `ViewMadePublic` for that View.

Suppose the preview read through position 42 in the event store. To record approval, the store checks for matching events after 42 and appends `ViewMadePublic` in one atomic operation. If a match exists, the append fails and the application re-evaluates the decision. A Tenant added at 43 would be harmless. A Room renamed at 44 would require fresh review.

The position says how far the read got. The query says which later changes matter. The [DCB specification](https://dcb.events/specification/) calls the combination an **append condition**.

## Where Cells stands

[One host](../iterations/005-edit-a-cell/design.md#one-host-per-demo) serialises writes per Organization today. [Database and Publication have separate Emmett streams](../adrs/0007-organization-event-storage.md). Checking the Publication stream version alone would miss Matt’s edit in the Database stream. Using DCB across hosts would require storage that can check both histories atomically with the append.

The cost is choosing the right events. Miss one and a stale approval can succeed. Include too many and unrelated work interrupts publication.

Cells hasn’t adopted DCB. [Approval covers future Names](../domain-model.md#publishing-the-rooms-view), so an ordinary Cell edit can save even when publication overtakes the draft.
