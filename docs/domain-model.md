# Cells domain model

The [lexicon](lexicon.md) defines the terms. The [story map](story-maps/from-source-to-shared-data.md) covers the wider product. Use fictional data in both demos. The host supplies a fake Cells Account. Cells has no sign-up, authentication or access grants between users.

## Who can open a private Table

An [Organization](lexicon.md#sharing) owns Databases, each containing Tables. The creator administers the Organization in the [private Table demo](../README.md#run-the-local-private-table-demo). The Rooms host supplies both Organization and administrator. [Access checks](../packages/application/src/organization.ts) cover the Account and full path on every private request, including retries.

**Example.** Colleen creates Wildflower → Wildflower Ski Days → Kids and adds Sam. After restart she sees Sam once. Matt cannot list Wildflower. Opening Kids gives him the same response as opening a missing Table. See the [executable examples](../features/private-table.feature).

## Record identity and labels

Each [Table](lexicon.md#data) starts empty with one Text Primary field, **Name**. A cell is identified by record UUID and Field UUID. Each record stores its values by Field ID.

**Example.** Retry Sam with the original ID and inputs and Colleen still has one Sam. A new ID creates a second Sam. Using the first ID for Sammy fails. The [application tests](../packages/application/tests/application.test.ts) cover these cases.

## Organization and Database streams

React and MCP use the [same commands and queries](../packages/application/src/index.ts). [Validation](../packages/application/src/schema.ts) normalises UUID case and requires nonblank Organization, Database and Table names. Record Names may be empty or repeated. Cells preserves entered text verbatim. Each creation event includes the new ID and initiating Account ID.

| Command | Event on first acceptance | Other data |
| --- | --- | --- |
| `CreateOrganization` | `OrganizationCreated` | Name |
| `CreateDatabase` | `DatabaseCreated` | Name and Organization ID |
| `CreateTable` | `TableCreated` | Name, Database ID and full Primary field definition including its ID |
| `AddRecord` | `RecordAdded` | Table ID and Name keyed by Field ID |
| `EditCell` | `CellEdited` | Edit ID, Account ID, Table ID, record ID, Field ID and new text |

A local Organization stream holds its creation. Each [Database](../packages/application/src/database.ts) has a separate stream for creation, Tables, Fields and records. Iterations [001](iterations/001-first-private-table/design.md#model-for-this-example) and 002 mixed these events in one Organization stream. Since 003, Cells rejects mixed streams, leaves them intact and requires a fresh demo store.

The Organization ID and Database ID select the stream. Each Database checks new Table, Field and record IDs against its own history. They must be distinct from each other and from the Database and Organization IDs. Two Databases can use the same record ID and store different values.

One host serialises writes per Organization to keep edits and publication approvals in order. The [store](../packages/storage/src/emmett.ts) checks the expected stream version. On conflict, Cells rechecks intent against current history. After a lost reply it checks whether the command was accepted before reporting failure.

[Queries](../packages/application/src/queries.ts) replay committed events without changing history. `ListOrganizations`, `ListDatabases` and `ListTables` build navigation. `OpenTable` takes the Primary field from `TableCreated`, adds rows in `RecordAdded` order and applies `CellEdited` to the matching record and Field.

In [005](iterations/005-edit-a-cell/design.md), the last accepted edit wins. Each deliberate edit gets a new ID. After checking access and the target Cell, the Database checks the edit ID against its history. A retry of the same edit succeeds without applying it again. A different target, actor or value cannot reuse that ID. A retried addition still matches the original `RecordAdded`, even after the Name changes.

## Publishing the Rooms View

In the [fictional Rooms example](iterations/003-publish-the-rooms-view/design.md), the Default View uses the Table path. Its revision is the position of the last Database event affecting that Table. Adding a Tenant leaves the Rooms revision unchanged.

The host orders edits and publication approvals within each Organization. A Name edit accepted before first approval changes the View revision, so the publisher must review a fresh summary. Once approved, the View follows later edits, including drafts started while private. [Data accepts edits independently of publication status](iterations/005-edit-a-cell/design.md#when-publication-and-editing-overlap).

1. Matt approves publishing current and future Room Names. [Publishing](../packages/application/src/publishing.ts) handles `PublishView` and records `ViewMadePublic` once in the View’s stream.
2. That event or a later `RecordAdded` or `CellEdited` in Rooms prompts the [Emmett consumer](../packages/publishing/src/delivery.ts) to deliver the approved output and verify it through public reads.
3. The consumer sends `RecordPublication`. Publishing records `PublicationCompleted` for each newly verified revision. Status compares that revision with the latest change. Reading status makes no external writes.

Group Host keeps Database and Publishing events in NCLT’s private Space. The public repository holds the Lexicon and current Room records. A Name edit updates the same public key. The publisher can skip intermediate revisions while recovering. Clearing a Name publishes an empty string. The [independent reader](../scripts/rooms-yaml.mjs) retrieves stable IDs and Names even with Cells offline.

## Planned behaviour

The [story map](story-maps/from-source-to-shared-data.md#proposed-first-iteration) includes sign-up, additional Fields, renaming, type changes and Links. Selective sharing and publishing arbitrary Views are also planned.

### Record edits and Links

Renaming the Primary field should preserve its ID, Text type and values.

**Example.** A picker helps Colleen distinguish two Kids called Sam. She links the second Sam to a Season and corrects the name to Sammy. The Link points to the record ID, so the Season shows Sammy and the first Sam stays unlinked.

### Example · One link, two ways to edit it

A coordinator adds a Season each year and reuses student and parent records. Selecting a parent in a student’s **Parents** field adds the student to that parent’s **Students** field. Both show the same Link. Renaming the parent updates every label. Unlinking from either end keeps both records.

Give a relationship its own Table when it needs Fields. Each **Pass Orders** record links a parent to a week and stores the quantity ordered for that week.

### Sharing and publishing

[Sharing](lexicon.md#sharing) grants access. Publishing makes data usable by other applications. For example, a coordinator could let a colleague edit a date privately and publish dates and locations to a read-only calendar.

[AT Protocol Spaces](lexicon.md#at-protocol) will govern permissioned records. Mapping selections to Spaces, revocation and deletion are [open questions](DECISIONS.md#design-choices). Hiding a Field in the grid leaves it readable in the underlying record. For example, a partner’s deal record should contain the stage while the team keeps email and notes in a separate access boundary.

A View editor should let people choose Fields. Cells will publish [only approved output](adrs/0003-use-emmett.md) as AT Protocol records readable through their Lexicons while Cells is offline. Events stay private.

Cells should version schemas and keep reusable Table and Field definitions, relationships and publication mappings private by default. Publishing that structure is a separate, later capability.
