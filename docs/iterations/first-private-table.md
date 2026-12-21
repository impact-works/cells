# First working example · Reopen a private Table

**Approved.** This is the first demonstration within [iteration one](../story-maps/from-source-to-shared-data.md#proposed-first-iteration). The [implementation plan](../superpowers/plans/2026-12-20-first-private-table.md) covers real local persistence, fake external services and an Airtable-style grid.

## What to demonstrate

In this fictional example, Colleen starts with an Account and no Organizations. She creates Wildflower, creates the Wildflower Ski Days Database in it, defines the Kids Table and adds Sam by hand. After Cells restarts she can find her way back from her list of Organizations to the same Table and see Sam once.

This exercises **Create an Organization**, **Create a Database**, the initial Table and Name Field in **Define Tables and Fields**, and **Add a record to a Table by hand**. Use the same capabilities for arbitrary names. Wildflower and Kids are example data.

Stop at that first saved row. Email sign-up, additional Fields, renaming, type changes, Links, creating records while linking and editing saved records remain in iteration one. Sharing, imports and publishing stay deferred. Use fictional data only. The [verification required for private records](../DECISIONS.md#design-choices) still applies.

## Approaches

An in-memory demonstration makes resets easy but loses Sam on restart. Using live services throughout would test more boundaries but require external accounts and make failure cases harder to reproduce. We chose real local persistence with fake external services so the first demonstration can prove recovery while staying self-contained.

Use a file-backed [Emmett SQLite event store](https://event-driven-io.github.io/emmett/event-stores/sqlite.html) for this single-process demonstration. It needs no separate database server. Production storage, concurrency across servers and coordination with real Space writes remain open. Verify a write, close and reopen against the chosen adapter version first.

## Behaviour

Use the [Cells vocabulary](../lexicon.md) and one set of examples for all [three Cucumber drivers](../adrs/0005-share-cucumber-features.md).

[Executable examples for keeping a private Table](../../tests/features/private-table.feature).

## Model for this example

**Organization access.** A local fake supplies a stable authenticated Account identity across restarts. Only the test host selects the actor. Both interfaces use the [same application package](../adrs/0001-share-one-application-package.md). The application resolves authority from the stored Organization for every read and write, including direct requests by ID. A rejected request reveals no private values and records no change.

**Data.** For this small example, use one event stream per Organization as the consistency boundary. It keeps parent existence and administrator authority together. It serializes unrelated writes within one Organization and replay cost grows with the roster. Reconsider this boundary before extending it to large or collaborative Databases.

- `CreateOrganization` starts an unused Organization ID. `OrganizationCreated` records its ID, name and creator’s Account ID. The creator becomes its administrator.
- `CreateDatabase` requires that Organization. `DatabaseCreated` records the parent ID, Database ID and name. The Database appears under its owner.
- `CreateTable` requires a Database in that Organization. `TableCreated` records the Database ID, Table ID, name and initial Primary field definition with its own ID, label Name and type Text. The Table and Field appear together.
- `AddRecord` requires that Table and its Primary field. `RecordAdded` records the Table ID, record ID and Text value keyed by Field ID. The default View shows the new row. Use [stable IDs](../domain-model.md#record-identity-and-labels) for references. A retry with the same ID and identical creation data returns the existing result. Conflicting reuse fails. Check authority before returning a prior result. Use the stream version to guard appends and recheck the rules on contention.

**Saving and reading.** Acknowledge a save after the event append commits. On a failed append, report failure and leave the saved roster unchanged. On an uncertain outcome, check the original ID before retrying. Build the navigation and Table queries from committed events. For this example, bring reads up to date before returning them. Replay must preserve identities and produce no external effects.

## How to check it

Keep the default application run fast with [in-memory adapters](../adrs/0004-isolate-io.md). Run the same examples directly, through MCP and through React using Playwright. Use a fake identity provider and fake any calls to email or AT Protocol Spaces. No live service credentials are needed.

In a separate persistence run, use an isolated database file per scenario. For the return to Kids, stop the application after the save succeeds. Start a new process with only the same file and Account identity. Use fresh clients and empty caches. Navigate back through the selected interface. Verify the original IDs and exactly one Sam in the persistence check. Also try creating the row through React and reading it through MCP after restart. This demonstrates a shared history. It gives no evidence about live Space delivery.

The builder chooses package layout, local transport, test harness and component primitives within the [accepted ADRs](../adrs/README.md). The first check ends when the new process can show the saved roster to Colleen and deny it to Matt.
