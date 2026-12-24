# 005 · Edit a Cell

Draft for review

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
- Keep composition keystrokes and switching windows from committing partial text. If publication status becomes unknown, hold the draft. If it becomes public during editing, require an explicit save after showing the new status. Preserve the draft and its identity on save failure. Distinguish a saved edit awaiting refresh or publication from a failed save.

## Acceptance examples

These examples extend the [private Table](../../../tests/features/private-table.feature) and [Rooms](../../../tests/features/publish-rooms.feature) features. Move them into the suite as they become executable. Keep gesture checks in the browser and the lost-reply check at the command boundary.

```gherkin
Feature: Editing the Name Cell
  An administrator edits a Cell (EditCell → CellEdited).
  A completed Publication follows public verification (RecordPublication → PublicationCompleted).

  Rule: An edit changes only the selected Cell
    Scenario: Colleen distinguishes two children called Sam
      Given Colleen administers a private Kids Table with two records named "Sam"
      When Colleen edits the second child's Name Cell to "Sammy"
      Then on reopening Kids she sees "Sam" and "Sammy" in that order
      And both records keep their original IDs
      And Kids stays private

  Rule: The last edit accepted by Cells wins
    Scenario: An earlier edit succeeded but its reply was lost
      Given Matt edited a Room's Name Cell from "Metal studio" to "Metal workshop" and lost the reply
      And a second edit to "Metal fabrication" succeeded in another tab
      When Matt retries the first edit
      Then the Name is still "Metal fabrication"
      And the Cell has been edited exactly twice

  Rule: A public View follows edits under the same public IDs
    Scenario: Clearing a Name keeps the Room
      Given "Gallery" is the only published Room
      When Matt clears its Name Cell
      Then Rooms still contains one record with a blank Name
      And the website script eventually lists the same public ID once with an empty Name

    Scenario: Public writes recover after two corrections
      Given "Metal studio" is the only published Room
      And only public writes are unavailable
      When Matt edits its Name Cell to "Metal workshop" and then to "Metal fabrication"
      Then Matt sees "Metal fabrication" and Public with Update pending
      When public writes recover
      Then the website script eventually lists only "Metal fabrication" under the original public ID
      And Matt sees Rooms as Public and Published
```

## Changes to the [domain model](../../domain-model.md)

**Sharing** checks the host's Account and the full Organization, Database and Table path before any edit or retry. A denied or missing target is unavailable. Keep the current administrator rules.

**Data** handles `EditCell` on the Database. React and MCP supply the path, record ID, Field ID, new text and an edit ID. Check the record and Field belong to that Table. Append `CellEdited` with the edit ID, initiating Account, Table, record, Field and value to the private Database stream. Replay in stream order for `OpenTable`. Preserve the original row position and all IDs. The edit advances only that Table's View revision, so an earlier publication preview expires even if its record count still matches.

Use a fresh edit ID per deliberate edit and reuse it on retry. After checking access, match the original accepted edit by ID within the Database, including actor, target and value. An exact retry returns success without appending. Conflicting reuse fails. Check an `AddRecord` retry against the original `RecordAdded`, even if the Name has since changed. No conflict dialog or client clock is needed.

**Publishing** keeps the one `ViewMadePublic` decision. The Emmett consumer also reacts to `CellEdited` on the published Table. Deliver current Names to NCLT's public repository using the existing keys. The public ID is derived from the View and record identity. Keep the AT URI stable. An empty Name is the string `""`. The public record carries no edit history, actor or private ID.

An already matching delivery succeeds on readback. Update a known earlier Room value in place, guard against overwriting a concurrent change and leave unexpected content alone. On retry, reread current state. Only after anonymous verification does the consumer send `RecordPublication` for the verified revision. A newer edit stays pending until verified. Keep I/O in the adapters.

## What the builder must verify

The [current writer](../../../packages/local/src/public-repo.ts) only creates records. Prove an in-place update on the pinned Group Host with update permission limited to the Rooms collection. Keep the Lexicon unchanged and private event writes create-only. Check whether an existing demo grant needs explicit reprovisioning. Never silently reset a demo.

Use the shared drivers for observable behaviour. Adapt existing tests that assume saved Cells are read-only or that Escape removes a new row. Check **+**, typing and Escape leave one blank row, and Enter followed by blur saves once. Reuse existing coverage where it already proves the rule. The builder can choose editor structure and the conditional write mechanism.

Leave other Fields, renaming a Field, deletion, undo, live collaboration, new permissions and website deployment for later.
