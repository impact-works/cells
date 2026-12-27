# 005 · Edit a Cell

[Implementation plan](plan.md)

Matt wants to correct a Room's Name without breaking the website's reference to it. Colleen needs the same edit in a private Table. Both examples are fictional.

This slice connects three cards on the [story map](../../story-maps/from-source-to-shared-data.md). An administrator can **edit a record by hand** in any Table. If the Rooms Default View is already public, Cells **updates the published records when the View changes**. The website script **uses those records in another application**. Stop at the YAML.

## First working example

Open the [local demo](../../../README.md) as Matt in NCLT → 606 Arts Space → Rooms. Publish the Default View once. At **Public · Published**, run `npm run --silent demo:yaml` and keep the three IDs.

Double-click **Metal studio**, enter **Metal workshop** and press Enter. Reopen Rooms to see the saved Name. Run the script again once publishing catches up. The same public ID now says **Metal workshop**. Wood studio and Gallery are unchanged. No second approval is needed. Anyone who can reach the local demo's public repository can read the result.

## Approaches

We chose **EditCell → CellEdited**. The [lexicon](../../lexicon.md#data) already defines a Cell by its record and Field. This gives the grid and MCP one way to change a value. Only the Text Primary field, **Name**, is editable in 005. **RenameRecord** would take one fewer ID but give the Primary field its own editing operation.

For recovery, deliver the latest approved View contents. Delivering every intermediate spelling in sequence would make readers wait for obsolete corrections. Private history preserves each accepted edit.

## What counts as a save

- Click a Name to select it. Double-click to edit the existing text or start typing to replace it. Enter commits and moves down if another row exists. Tab or clicking away commits. Escape discards the draft. Delete on a selected Cell clears its value. Leaving an unchanged draft sends no command.
- Clicking **+** immediately adds one record with an empty Name and opens its editor. Escape leaves that record in place. MCP can still add a named record in one call. Empty and duplicate record Names are valid. Preserve entered text verbatim. Organization, Database and Table names still require non-whitespace text.
- A blank Room can appear publicly before anyone types. The publication summary should mention blanks, additions and future edits. Keep the Public indicator visible. Clearing a Name leaves the record in the View, and anyone who copied an earlier public Name may retain it.
- Keep composition keystrokes and switching windows from committing partial text. Preserve the draft and its identity on save failure. Distinguish a saved edit awaiting refresh or publication from a failed save.

## When publication and editing overlap

Matt decided that the publisher’s approval covers current and future Names. The host serialises edits and approvals for the Organization. The order in which it accepts them matters.

- **Approval first.** In a fictional example, Matt starts editing Gallery while Rooms is private. Sarah publishes Rooms. Matt clicks away, saving North Gallery once. The independent reader sees North Gallery under Gallery’s public ID. The same applies if Matt clicks away first but the save reaches the host after approval.
- **Edit first.** Sarah previews Gallery and Matt saves North Gallery before she approves. The record count is unchanged, but Sarah must review the updated summary.

The grid shows publication status and reports failed checks. Editing continues while status is unknown or changes to Public. An authorised edit can become public before the editor learns of the new audience. React and MCP both save without another confirmation. In-app notifications are deferred.

## Acceptance examples

The [private Table feature](../../../features/private-table.feature) covers correcting the second of two children called Sam. The [Rooms feature](../../../features/publish-view.feature) covers clearing a published Name and recovering after two corrections. The [application tests](../../../packages/application/tests/application.test.ts) cover a stale preview and retrying an earlier edit after a later one succeeds. The [browser tests](../../../packages/acceptance/browser.test.ts) cover gestures, focus and recovery. They use two tabs for the same demo administrator to check publication during a draft and during a delayed save.

## Changes to the [domain model](../../domain-model.md)

**Sharing** checks the host's Account and the full Organization, Database and Table path before any edit or retry. A denied or missing target is unavailable. Keep the current administrator rules.

**Data** handles `EditCell` on the Database. React and MCP supply the path, record ID, Field ID, new text and an edit ID. Check the record and Field belong to that Table. Append `CellEdited` with the edit ID, initiating Account, Table, record, Field and value to the private Database stream. Replay in stream order for `OpenTable`. Preserve the original row position and all IDs. The edit advances only that Table's View revision, so an earlier publication preview expires even if its record count still matches.

Use a fresh edit ID per deliberate edit and reuse it on retry. After checking access, match the original accepted edit by ID within the Database, including actor, target and value. An exact retry returns success without appending. Conflicting reuse fails. Check an `AddRecord` retry against the original `RecordAdded`, even if the Name has since changed. No conflict dialog or client clock is needed.

**Publishing** keeps the one `ViewMadePublic` decision. The Emmett consumer also reacts to `CellEdited` on the published Table. Deliver current Names to NCLT's public repository using the existing keys. The public ID is derived from the View and record identity. Keep the AT URI stable. An empty Name is the string `""`. The public record carries no edit history, actor or private ID.

An already matching delivery succeeds on readback. Update a known earlier Room value in place, guard against overwriting a concurrent change and leave unexpected content alone. On retry, reread current state. Only after anonymous verification does the consumer send `RecordPublication` for the verified revision. A newer edit stays pending until verified. Keep I/O in the adapters.

### One host per demo

Run a single Cells host against the demo, with one delivery consumer. Multiple tabs can use the same host. Each Room update checks the observed record CID. A Name that changes and changes back has its original CID again. A delayed write could then replace the newer revision if two publishers run concurrently, or if the repository processes a timed-out request after a later delivery. Supporting concurrent hosts would require coordination across both private streams and public writes.

## What the builder must verify

Iteration 003’s [writer](../../../packages/publishing/src/public-repo.ts) could only create records. Prove an in-place update on the pinned Group Host with update permission limited to the Rooms collection. Keep the Lexicon unchanged and private event writes create-only. Check whether an existing demo grant needs explicit reprovisioning. Never silently reset a demo.

Use the shared drivers for observable behaviour. Adapt existing tests that assume saved Cells are read-only or that Escape removes a new row. Check **+**, typing and Escape leave one blank row, and Enter followed by blur saves once. Reuse existing coverage where it already proves the rule. The builder can choose editor structure and the conditional write mechanism.

Leave other Fields, renaming a Field, deletion, undo, live collaboration, new permissions and website deployment for later.
