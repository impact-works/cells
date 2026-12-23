# Cells domain model · Draft

People build a relational [database](lexicon.md#data) by linking records across tables. Each table defines the fields for its records. A spreadsheet is one way to work with the database. In the grid, a cell shows one record’s value for one field.

## Record identity and labels

Each Table starts with a **Primary field** called **Name**. Its heading can change and its type stays Text. Renaming the heading changes no record values. Editing a record’s name updates its label wherever it is linked.

**Proposed implementation.** Assign each record a permanent UUID when it is created. Keep it in record metadata, outside the editable Fields. Links and commands refer to records by ID. Both the grid and MCP can show the current label for an ID.

**Fictional example.** Two Kids are named Sam. Colleen links the second Sam to a Season, then corrects that Kid’s name to Sammy. The Season now shows Sammy. The first Sam remains unlinked. The picker needs enough context for Colleen to tell the two records apart before she chooses.

## Example · One link, two ways to edit it

A coordinator can use one ski days database across several seasons. Each year, they can add a record to **Seasons** and reuse the existing student and parent records.

When the coordinator picks a parent in a student’s **Parents** field, the parent’s **Students** field shows that student. Both fields show the same link. Correcting the parent’s name updates the label wherever it appears. Removing the link from either end keeps both records.

When a relationship needs its own fields, give it a table. Each **Pass Orders** record links a parent to a week and holds the quantity ordered. The same parent can order different quantities for different weeks.

## Sharing and publishing

**[003 · Publish the Rooms View](iterations/003-publish-the-rooms-view/design.md).** Cells now checks Organization access separately from the [Database aggregate](../packages/application/src/database.ts) that owns Tables, Fields and records. Each Database has its own stream. This replaces the single Organization stream used in 001 and 002. The built-in Default View uses its Table’s identity. In Publishing, one aggregate per View tracks the decision to make it public and the last completed Publication.

Matt confirms the summary. Publishing accepts `PublishView` and records `ViewMadePublic` once. Adding Pottery studio later produces only `RecordAdded` in the Database. Either event prompts an Emmett consumer to write the approved output and check it through the public reader. The consumer then sends `RecordPublication` through the application. The aggregate records `PublicationCompleted` for each newly verified revision. The status query compares the last completed revision with the latest change to the View. Rebuilding the query makes no external writes.

[Sharing](lexicon.md#sharing) grants access. Publishing makes selected data available in a form that other applications can use.

**Example.** A ski days coordinator can share a date with a colleague for editing without publishing anything. The coordinator can also publish dates and locations for a calendar app without giving readers permission to edit the database.

Cells publishes selected data to an [AT Protocol Space](lexicon.md#at-protocol) for an authorised audience or to the public repository for everyone. [Spaces are the foundation for permissioned records](DECISIONS.md#design-choices). Cells still needs to define how it maps selected records and fields to Spaces and handles revocation and deletion.

**Fictional CRM example.** If a partner can see a deal’s stage, the record they can read contains the stage. The contact’s email and private notes stay within the team’s access boundary. Hiding a field in the grid leaves the underlying Space record readable by anyone with access to it.

The editor chooses which fields to publish. Cells maps those fields to [AT Protocol records](lexicon.md#at-protocol). Another application with access can read those records using the published Lexicons, even when Cells is offline. Cells handles schema versioning so the editor can keep working.

Initially, Cells keeps the definitions of tables, fields and relationships local, together with the mappings used for publication. It saves these definitions as data so someone can reuse the structure with fresh records. Publishing that structure is a separate, later capability.
