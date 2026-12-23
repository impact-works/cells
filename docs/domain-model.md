# Cells domain model

The [local demo](../README.md#run-the-local-private-table-demo) lets someone create an Organization, a Database and a Table, add records and reopen the Table after a restart. The [lexicon](lexicon.md) groups the terms by context. The [story map](story-maps/from-source-to-shared-data.md) covers the wider product.

## Who can open a private Table

An [Organization](lexicon.md#sharing) owns its Databases. Each Database contains Tables. In the private Table demo the creator administers the Organization. In the Rooms demo the host supplies the Organization and its administrator. [Cells checks access](../packages/application/src/organization.ts) and the full path to the data on every private request, including retries.

**Fictional example.** Colleen creates Wildflower, then the Wildflower Ski Days Database and its Kids Table. She adds Sam. When she comes back, she can find Kids under the same Database and see Sam once. Matt uses a different Account. Wildflower is absent from his list of Organizations, and opening Kids gives him the same result as opening a missing Table. These are [executable examples](../tests/features/private-table.feature).

The local host supplies a fake Account ID. There is no sign-up, authentication or way to grant another Account access. Use fictional data only.

## Record identity and labels

Each [Table](lexicon.md#data) starts empty with one Text Primary field called **Name**. This is the only Field supported today. Records and Fields have their own UUIDs. A record stores its text under the Field ID. Together the record ID and Field ID identify a cell.

**Fictional example.** Colleen saves Sam. Retrying that save with the same ID and inputs leaves one Sam. Adding Sam with a fresh ID creates a second record. Trying to add Sammy under the first ID fails. The [application tests](../tests/application.test.ts) cover equal names, retries and conflicting IDs.

## Organization and Database streams

The React grid and MCP server use the [same commands and queries](../packages/application/src/index.ts). The application validates UUIDs and rejects blank names. A locally created Organization has its own stream. Each [Database](../packages/application/src/database.ts) has a separate stream for its Tables, Fields and records. Every creation event includes the initiating Account ID.

| Command | Event on first success | What the event records |
| --- | --- | --- |
| `CreateOrganization` | `OrganizationCreated` | The Organization’s ID, name and creator’s Account ID |
| `CreateDatabase` | `DatabaseCreated` | The Database’s ID, name and owning Organization ID |
| `CreateTable` | `TableCreated` | The Table’s ID, name, Database ID and complete Primary field definition, including its ID |
| `AddRecord` | `RecordAdded` | The record’s ID, Table ID and Name value keyed by Field ID |

The [application](../packages/application/src/index.ts) checks for a matching retry before appending a new event. In this single-writer demo it serialises creation checks per Organization to catch ID reuse across Databases. The [Emmett SQLite store](../packages/local/src/sqlite.ts) checks the target stream version on append. On a version conflict, the application rechecks the command against the latest history.

The [queries](../packages/application/src/queries.ts) `ListOrganizations`, `ListDatabases` and `ListTables` build the navigation from committed events. `OpenTable` takes the Primary field from `TableCreated` and the Table’s rows from `RecordAdded` events. Reopening a Table leaves its history unchanged.

[Iteration 001](iterations/001-first-private-table/design.md#model-for-this-example) and iteration 002 used a single stream for the whole Organization. The split in 003 requires a fresh demo store. Cells leaves old mixed streams intact.

## Publishing the Rooms View

In the fictional [003 example](iterations/003-publish-the-rooms-view/design.md), the Default View uses the Table’s path. Its revision is the position of the latest Database event affecting that Table. Adding a Tenant leaves the Rooms revision unchanged.

Matt confirms that anyone may read the Names of current and future Rooms. The [Publishing aggregate](../packages/application/src/publishing.ts) records `ViewMadePublic` once in response to `PublishView`. Adding Pottery studio later produces `RecordAdded` in the Database. Either event prompts an Emmett consumer to write the approved output and verify it through the public reader. The consumer then sends `RecordPublication` through the application. The aggregate records `PublicationCompleted` for each newly verified revision in the View’s own stream.

The Group Host keeps Database and Publishing events in NCLT’s private Space. Its public repository holds the Lexicon and Room records. An [independent reader](../scripts/rooms-yaml.mjs) can recover stable IDs and Names while Cells is offline. The status query compares the last completed revision with the latest change to the View. Rebuilding the query makes no external writes.

## Planned behaviour

The [story map](story-maps/from-source-to-shared-data.md#proposed-first-iteration) also calls for sign-up, additional Fields, renaming, type changes, editing saved records and Links. Sharing with selected people and publishing arbitrary Views remain planned.

### Record edits and Links

Renaming the Primary field should preserve its ID, Text type and values. A Link should refer to a record by ID so that changing its name updates the label everywhere it is linked. Once edits are possible, the application will need to distinguish the original creation used to recognise a retry from the current value shown by `OpenTable`.

**Fictional example.** Colleen links the second Sam to a Season, then corrects that Kid’s name to Sammy. The Season now shows Sammy. The first Sam remains unlinked. The picker needs enough context for Colleen to tell the two records apart before she chooses.

### Example · One link, two ways to edit it

A coordinator can use one ski days database across several seasons. Each year, they can add a record to **Seasons** and reuse the existing student and parent records.

When the coordinator picks a parent in a student’s **Parents** field, the parent’s **Students** field shows that student. Both fields show the same link. Correcting the parent’s name updates the label wherever it appears. Removing the link from either end keeps both records.

When a relationship needs its own fields, give it a table. Each **Pass Orders** record links a parent to a week and holds the quantity ordered. The same parent can order different quantities for different weeks.

### Sharing and publishing

[Sharing](lexicon.md#sharing) grants access. Publishing makes selected data available in a form that other applications can use.

**Example.** A ski days coordinator can share a date with a colleague for editing without publishing anything. The coordinator can also publish dates and locations for a calendar app without giving readers permission to edit the database.

The [design decision](DECISIONS.md#design-choices) is to use [AT Protocol Spaces](lexicon.md#at-protocol) for permissioned records. Public records can go in a public repository. How selections map to Spaces and how revocation and deletion work remain open.

**Fictional CRM example.** If a partner can see a deal’s stage, the record they can read contains the stage. The contact’s email and private notes stay within the team’s access boundary. Hiding a field in the grid leaves the underlying Space record readable by anyone with access to it.

In a future View editor, people should be able to choose which Fields to publish. Cells will map [only the approved View output](adrs/0003-use-emmett.md) to AT Protocol records. Application events stay private. Another application with access should be able to read the published records using their Lexicons, even when Cells is offline.

Cells should handle schema versioning. The plan is to keep Table and Field definitions, relationships and publication mappings private by default so people can reuse them with fresh records. Publishing that structure is a separate, later capability.
