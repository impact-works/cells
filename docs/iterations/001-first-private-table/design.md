# Iteration 001 · First private Table design

**Approved and implemented locally.** This design covers the first demonstration of [iteration 001](../../story-maps/from-source-to-shared-data.md#proposed-first-iteration). [Run the demo](../../../README.md#run-the-local-private-table-demo) or read the [implementation plan](plan.md).

## What to demonstrate

In this fictional example, Colleen starts with an Account and no Organizations. She creates Wildflower, creates the Wildflower Ski Days Database in it, defines the Kids Table and adds Sam by hand. After Cells restarts she can find her way back from her list of Organizations to the same Table and see Sam once.

This exercises **Create an Organization**, **Create a Database**, the initial Table and Name Field in **Define Tables and Fields**, and **Add a record to a Table by hand**. Use the same capabilities for arbitrary names. Wildflower and Kids are example data.

The demonstration ends at the first saved row. The Table can hold more records. Email sign-up, additional Fields, renaming, type changes, Links, creating records while linking and editing saved records were outside this demonstration, as were sharing, imports and publishing. Use fictional data only. The [verification required for private records](../../DECISIONS.md#design-choices) still applies.

## Approaches

An in-memory demonstration makes resets easy but loses Sam on restart. Using live services throughout would test more boundaries but require external accounts and make failure cases harder to reproduce. We chose real local persistence with fake external services so the first demonstration can prove recovery while staying self-contained.

The single-process demo uses a file-backed [Emmett SQLite event store](https://event-driven-io.github.io/emmett/event-stores/sqlite.html). The [storage tests](../../../packages/storage/tests/store.test.ts) check that a fresh connection can discover and read a saved Organization. Production storage, concurrency across servers and coordination with real Space writes remain open.

## Behaviour

The [private Table scenarios](../../../features/private-table.feature) use the [Cells vocabulary](../../lexicon.md). The [step definitions](../../../packages/acceptance/support/steps.ts) run the same examples [directly, through MCP or through the React grid](../../adrs/0005-share-cucumber-features.md).

## Model for this example

**Organization access.** The host supplies a fake Account ID. Both interfaces use the [same application package](../../adrs/0001-share-one-application-package.md). The creator administers the whole Organization. Cells checks the creator’s Account ID on reads and writes, including retries and direct requests by ID. A denied request reveals no private values and records no change.

**Data.** Iteration 001 kept the Organization and its Databases in one event stream. Each Database belongs to an Organization, each Table to a Database and each record to a Table. Cells checks the full path before accepting a change. Iteration 003 separated [Organization and Database streams](../../domain-model.md#organization-and-database-streams).

**Saving and reading.** Cells acknowledges a new record after the event commits. A failed write that never committed leaves the roster unchanged. If the store’s reply is lost, Cells checks the [original ID and inputs](../../domain-model.md#record-identity-and-labels) against the saved history. A matching retry returns the same ID. Conflicting reuse fails. The [application tests](../../../packages/application/tests/application.test.ts) cover these cases, concurrent writes and reopening a Table without changing its history.

## How to check it

The [test commands](../../../README.md#run-the-local-private-table-demo) run the same scenarios directly, through MCP and through React using Playwright. The default run uses [in-memory adapters](../../adrs/0004-isolate-io.md). No live service credentials are needed.

The persistence checks use an isolated database file per scenario. For the return to Kids, a fresh process reopens the file with the same Account identity. The scenario checks the original IDs and exactly one Sam. The [browser-to-MCP test](../../../packages/acceptance/browser.test.ts) also reads a row created in React through MCP after a restart. These checks cover local storage. Later experiments tested [private Space storage](../002-emmett-atproto/verification.md) and [public delivery](../003-publish-the-rooms-view/verification.md) on disposable hosts.
