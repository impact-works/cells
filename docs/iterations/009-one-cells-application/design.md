# 009 · One Cells application

Approved design. The [story map](../../story-map.yaml) records the founder’s choices and proposed examples. The implementation details below are recommendations for this iteration.

## What Matt can try

From a clean checkout, run the regular application with optional fictional data. Sign in as Clara, open **Wildflower → Wildflower Ski Days → Hills**, copy the published link and open it signed out. Nina sees **Hills**, **Published by Wildflower** and a read-only grid. Change **Pine Ridge** to **Pine Summit** as Clara. Once published, reloading Nina’s link shows the correction. An AT Protocol reader finds the updated row under its original public ID.

Then create a different Table, publish its empty Default View and add a record. This is the same journey for any Table. No startup option selects a customer, Account, Table or publishing destination. The application also works from an empty installation.

## Approaches

- **One application.** Extend the signed-in host from [008](../008-create-an-organization-locally/design.md) with the private grid and Publishing. Separate launchers let the early experiments run in isolation but left a signed-in user unable to edit a Table. Reuse the behaviour and remove those launchers. Docker Compose runs supporting services. Running Node and Vite directly keeps the edit loop on the developer’s machine.
- **One row Lexicon and Collection per published View.** A shared Collection would reduce the number of schemas and grants but require readers to separate unrelated datasets. Hills and Bus stops get independent types even with identical Fields. The shared public View record describes where to read each dataset.
- **Readable links.** A web address containing the full AT URI would carry the permanent identity directly. A short link is easier to share. Cells can resolve it to the underlying AT URI. The Group Host serves public data. Resolving a web link with Cells offline is outside 009.
- **Grant on first publication of each View.** Asking up front would give Cells publishing authority before the administrator has chosen any data. Keep the private connection separate. Acquire public write permission only after confirmation.

## Stories and examples

Use the [Cells lexicon](../../lexicon.md). Keep existing examples in their feature files. The new examples below describe the changes to make there during implementation. Use focused integration checks for service setup and raw records.

### Run Cells locally and seed a development environment

The proposed developer workflow uses Node 24 and Docker Compose. After `npm ci`, run `docker compose up -d --wait` from the root. Run `npm run seed` if wanted, then `npm run dev`. Use the same server with the built UI for `npm run build` and `npm start`. Document one origin for sign-in, callbacks and links. In development proxy the application routes through Vite. Keep the app usable without an MCP client.

The root `compose.yaml` starts the local PDS, PLC directory, Group Host and Mailpit. Retain the tested identity service with its persistent directory and PDS if useful. Keep local services on loopback. Persist the operator’s SQLite data and protected connections outside the web root. The operator DID and service origins come from configuration. Provide the local operator identity needed for bootstrap separately from optional business data. Document how Matt issues the first System invitation on an unseeded installation.

| Starting point | Observable result |
| --- | --- |
| No seed | No example Organizations, Tables or pending invitations. Matt can issue a System invitation. |
| Matt, System operator | Can manage System invitations. This role alone cannot open Wildflower’s private data. |
| Nina | A pending System invitation in Mailpit lets her try either signup path in separate fresh runs. |
| Bryan | Can return with an existing local identity and create an Organization from an empty home. |
| Clara | Signs in by email. Wildflower has private Kids (five records), private Bus stops (four) and published Hills (Pine Ridge, Cedar Peak, Snowcap). |
| Repeat seed and restart | After Clara corrects Pine Ridge and adds Birch Hill, the original link shows four hills. No duplicate invitations, Accounts, Groups or rows. Private edits survive. |

Create fictional data through ordinary application operations and wait for a readable public View. Keep seed credentials local to development. Record progress so interrupted setup can resume safely or report the exact unresolved step. Startup never seeds or resets. Supply an explicit development reset. A normal stop and restart preserves the data.

Remove the old demo scripts, package commands, Compose variants, fixture-specific runtime paths and demo jobs. Replace current walkthroughs and links. Preserve dated iteration evidence. Give one-time cleanup instructions for the old demo projects, their volumes and local files, scoped to known demo locations. Start fresh under the [development policy](../../development/README.md#backwards-compatibility). No migration, old event readers or aliases. Retain replay and restart checks for current data.

### Edit private Tables after signing in

Keep [joining Cells](../../../features/join-cells.feature) and [creating an Organization](../../../features/create-organization.feature) working. Use **System operator**, **System invitation** and **Organization administrator** consistently in application code, MCP, UI, tests and documentation. Reserve **Organization invitation** for later. Retain email and existing-identity sign-in, including the optional external provider path.

Run the [private Table examples](../../../features/private-table.feature) through the signed-in application. Clara can create Tables in an existing or new Database, add records and edit or clear the single Text Field **Name**. Reuse the grid’s editing and retry behaviour. A bookmark still opens after restart for Clara. Bryan cannot open the same private URL or change its data through MCP, even if he creates his own Wildflower. An old tab cannot act as the next signed-in Account.

### Publish the Default View of any Table

Generalise the [publishing rules](../../../features/publish-view.feature) beyond Rooms. Show the full Table name as the Default View name with no separate edit. Show the Organization as publisher, Name, count, blank values, future additions and edits, and the fact that others can keep copies. Identify the Database in Clara’s private confirmation so she can distinguish two Tables called Hills. Omit it from all public output. Cancelling a preview publishes nothing and obtains no public write grant.

**Rule: Each published View has its own Lexicon**

**Scenario: An Organization administrator publishes two Default Views**

Given Clara has Hills, Bus stops and Kids in Wildflower, each with only Name, when she publishes Hills and Bus stops separately, each View has its own public record, row Lexicon and Collection. A reader lists Pine Ridge from Hills and Library from Bus stops. Kids and the event history remain private. Adding Birch Hill leaves both Lexicons unchanged.

**Rule: Publishing a View requires Permission for that View**

**Scenario: An Organization administrator publishes a second View**

Given Hills is published, when permission for Bus stops is refused, Bus stops stays private. Editing Pine Ridge still updates Hills. Distinguish this refusal from a delivery outage after approval, when the existing Publishing or Update pending behaviour applies.

Also check an empty View, two Tables called Hills in different Databases, two Organizations called Wildflower, duplicate row names and a changed preview. Publishing one Hills cannot expose the other. Once both are approved, their links and Collections are distinct. Keep the [existing stale-edit protection](../../development/README.md#when-would-we-revisit-dynamic-consistency-boundaries).

### Copy a public address, open the View and read its records

**Rule: A published View is available without an Account**

**Scenario: Someone opens a published View**

Given Clara has published Hills, when Nina opens Clara’s link signed out, she sees the View name, publisher and published Names. The same address gives Clara the same read-only grid while signed in. There are no private navigation tabs or editing controls. An empty published View shows the Name column and zero rows.

Offer Copy link once the first Publication is verified. Provide the same address through MCP. Use the configured origin and a path such as `/wildflower/views/hills`. Keep it stable through additions, edits, restarts and repeat seeding. A public reader can discover the AT URI from the page and read the View, its schema and all row pages without credentials or installation files. Document this with one small, generic example outside the app’s startup commands.

Serve the grid from the public records. While a Name update is waiting to be written, a reload still shows the old public value. After delivery it shows the correction. If public reads fail, report that the View is unavailable. Never fill gaps from the private grid or expose private data in the page payload. Unknown or private links reveal no private names. Reload is sufficient.

## Model and implementation choices

### One host and one command path

Use the [shared application](../../adrs/0001-share-one-application-package.md) for browser and stdio MCP. Keep the existing option to launch the same host with stdio enabled for an assistant and the browser together. Document how to switch from web-only mode. Enforce a single writer per installation, including seed runs. Keep stdout clear for MCP. HTTP MCP and delegated assistant scopes belong to 010.

Identity and Access derives the Account from the live session. Sharing checks current Organization authority. Extend the signed-in adapter beyond Organization and Database creation to the existing Table commands, queries, approval and status. Add a public View query with only public inputs and results, available from both adapters. Keep private reads and actions behind the same Account checks. Retain the current private creator DID association and `accountId` on user events. Multiple-author attribution is deferred.

The Database aggregate retains `CreateTable`, `AddRecord` and `EditCell` and the corresponding `TableCreated`, `RecordAdded` and `CellEdited` events. A Default View is identified by Organization, Database and Table IDs. Keep the [separate Database and Publishing streams](../../adrs/0007-organization-event-storage.md) in the Organization’s private Space. Use the existing event envelope. Proposed private names are `social.cells.private` and `social.cells.event` with Space key `cells`. Distinct Group DIDs separate Organizations.

### From preview to publication

1. Derive the destination on the server. Replace the single configured Rooms binding with a binding per Default View. `PreviewPublication` returns the approved scope for review, including the exact publisher, name, Field, revision and proposed destination. Treat any returned client data as untrusted. Preview has no public effects.
2. On `PublishView`, verify the current session, administrator, Group, Table path, Field, revision and destination. A stale preview gets a fresh summary. Serialise competing edits and approvals per Organization across sessions. Reserve names atomically across Organizations in the operator store. Check uniqueness again before committing. If a race changes the preview, request a new review. Retries for the same View reuse its binding.
3. Obtain a separate Group Host grant for first publication. Request only the operations needed for that row Collection, creating its schema and creating the public View record. Shared metadata Collections require application checks on the exact record keys too. Check the returned member, Group, actions and Collections. Bind any provider consent to the originating request and signed-in identity as in 008. Use the browser for required external consent through MCP. Recheck state after consent. Refusal, stale approval or identity change leaves the View private. Protect tokens separately from events and dispose of unused grants.
4. Append `ViewMadePublic` against the expected Publishing stream version with the path, actor, approved Field and revision, publisher, public name, stable address and destination. This records the decision. Only then may delivery start. Keep protected pending setup recoverable across an interruption. No duplicate approval or public records after a lost reply.
5. Deliver independently for each approved View, including after restart with nobody signed in. Rebuild pending work by comparing the latest relevant Database revision with the last confirmed Publication. Replaying events alone performs no writes to the public Repository. Verify the schema, public rows and View record by anonymous read before appending `PublicationCompleted` for that revision. A newer edit stays pending. An unrelated Table edit leaves this View alone.

Keep Private, Public · Publishing, Public · Published and Public · Update pending visible through the same status query. Retry transient delivery failures. On denied access stop writes, explain the blockage to the administrator and keep private history intact. Never widen a grant to recover. Verify real Group Host support for two independent publishing grants early. A rejected second grant must leave the first usable.

### Public AT Protocol records

These are proposed wire details. Keep Cells’ shared View schema separate from each generated row schema. Store the View record, row Lexicon and rows in the publishing Organization’s public Repository.

| Example | Meaning |
| --- | --- |
| `/wildflower/views/hills` | Cells resolves the readable address to the Group DID and stable View record key. |
| `at://<group-did>/social.cells.view/<key>` | Stable View identity. The record carries the View name, publisher name and row Collection NSID. |
| `social.cells.wildflower.views.hills` | Row Collection and Lexicon ID. Read its schema at `com.atproto.lexicon.schema` using the NSID as record key. |
| `social.cells.wildflower.views.busStops` | Independent Collection for Bus stops. |
| `social.cells.wildflower2.views.hills` | Another publisher with the same display name. |

Keep the automatically assigned Group handle opaque during private setup. Allocate the readable public namespace at first publication. Retain it separately from the handle. Generate deterministic, valid, bounded names from display names, with a neutral fallback and numeric suffixes for collisions, including after normalisation. Keep original display names intact. Reserve both path and NSID together. One Organization publishing another Hills uses a fresh suffix such as `hills2`. Never derive authority from the name alone.

Use stable opaque public keys as in [003](../003-publish-the-rooms-view/design.md). Expose only the intended public fields and protocol metadata. Each row has its Collection as `$type` and a string `name`, including the empty string. Publish the schema even for zero rows. Create the View record after the first schema and rows are ready. Validate each paginated read and check existing content before retries. Never overwrite unrelated content. A partial write may already be visible to an AT Protocol reader. Completion means the full revision has been verified.

Use the configured local Group Host for local reads. Expose the public record location so a reader can start from the web link without access to local configuration. No arbitrary reader-supplied host, private grants or forwarding of browser credentials. Document the shared View Lexicon and test its records against it. Real DNS publication and [Lexicon discovery](https://atproto.com/guides/publishing-lexicons) belong to hosting. Adding rows or editing Names leaves the row Lexicon unchanged. Revisit automatic versioning with the first changes to published Fields.

## Verification, delivery and limits

- Start from the [shared scenarios](../../../features). Use direct setup for Givens and the selected driver for actions and observations. Check direct, file, stdio MCP and browser paths, including stale sessions, denied access, stale previews, empty Views, duplicate names, retries and independent reads. Keep runtime fixtures in tests and seed data only.
- Verify clean install, lint, type checks, unit tests, build and browser journeys. Inspect narrow and desktop screenshots. Use real local services to exercise signup, grants, two publications, anonymous reads, restart and repeat seed. Check a bookmarked Database as Clara before and after restart and as Bryan. Inspect public records and private Space permissions using fictional data.
- Work on a dedicated branch. Review the implementation, fix findings and verify the final revision in GitHub Actions with root Compose on Ubuntu. Record the commit, runs, actual results, gaps and a short Mac walkthrough in `verification.md`. Merge to main after review and green checks. Leave the branch unmerged if those conditions fail. A Mac or real external identity trial needs separate evidence.
- Stop at one locally runnable application. Hosting, real outbound mail, production DNS, HTTP MCP, Organization invitations, additional Fields, independent View naming, editing handles, migrations and multiple administrators remain outside 009. The builder owns module layout, command internals and test mechanics. Bring back any provider limitation that would change the agreed permission boundary.
