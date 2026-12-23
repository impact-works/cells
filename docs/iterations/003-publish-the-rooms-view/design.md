# Iteration 003 · Publish the Rooms View

**Approved.** Prove that an Organization can keep its Database private, publish one View once and keep another application supplied with current data. The reader must work while Cells is stopped. Use fictional data on a disposable local Group Host.

## Try it

Start with the example NCLT Organization already configured, Matt as its administrator and one valid authorisation. Matt creates the **606 Arts Space** Database and the **Rooms** Table. The **Default View** contains every row and just the Text Field **Name**. Add Metal studio, Wood studio and Gallery. A public reader finds no Rooms.

These are the three [selected stories](../../story-maps/from-source-to-shared-data.md#003--publish-the-rooms-view). The [Gherkin examples](../../../tests/features/publish-rooms.feature) are their acceptance criteria.

1. **Publish a View.** Matt reviews the summary and confirms. Wait for **Public · Published**. Anyone can now read the Lexicon and three Rooms. An empty View can also be published.
2. **Use published records in another application.** Stop Cells, leave the Group Host running and generate YAML with the independent script. Check the three Names and save the IDs for comparison.
3. **Update published records when a View changes.** Restart Cells. Matt adds Pottery studio. After the automatic update, rerun the script. It should return four Rooms exactly once, with the original three IDs unchanged. Adding a Tenant should have no effect.

Stop at the YAML. No GitHub Action, website changes or internet publication. Anyone needing a running Cells server, a private credential or knowledge of Cells events to generate the YAML would defeat the purpose.

## What Matt sees

The React grid and MCP use the [same application](../../adrs/0001-share-one-application-package.md) for preview, publication and status. Both present the same summary.

> **Publish the Rooms Default View?**
>
> NCLT · 606 Arts Space
>
> Anyone will be able to read and copy the **Name** of all **3 Rooms**, including the Names of Rooms you add later. Others can keep copies.
>
> **Cancel**  ·  **Publish**

Show the actual count, including zero. Cancelling or closing the preview changes nothing. A preview returns the target, proposed Field and current View revision. Require an explicit confirmation of that summary. Recheck authority and target on every attempt. If the View changed before Cells checks the confirmation, return a fresh summary for review. Check for a previously committed identical request before rejecting a stale retry. Later rows are covered. Keep the approved Field fixed by ID so that adding another Field in future cannot silently widen the Publication.

**Confirmation through MCP.** When Matt asks an assistant to publish, the MCP server obtains the authorised preview and asks the client to show Matt the summary using [form elicitation](https://modelcontextprotocol.io/specification/2025-11-25/client/elicitation). For 003 we trust the client to ask Matt and report his answer. Cells cannot independently prove who clicked. Revisit this trust assumption with authentication.

- Ask for a single explicit choice to publish, with no preselected approval. Only an accepted form with an affirmative answer allows the server to submit `PublishView` for that preview. An assistant cannot supply approval as a tool argument. Only the trusted consumer may submit `RecordPublication` after verifying delivery.
- A refusal, dismissal, missing or invalid answer, timeout or disconnect before approval leaves the View private. A changed preview needs fresh approval. Once accepted and committed, later additions and delivery retries need no further prompt.
- If the client cannot show the form, tell Matt to open **NCLT → 606 Arts Space → Rooms** in Cells and choose **Publish**. End the tool call without making the View public. The grid loads a fresh summary and checks access again. No pending approval or second running host is required.

**Public** stays beside the View once the decision commits. Explain that new Rooms become public automatically. Progress is a separate observation.

| Private history | Display |
| --- | --- |
| No `ViewMadePublic` | Private |
| `ViewMadePublic` recorded, awaiting the first `PublicationCompleted` | Public · Publishing… |
| Latest View revision verified | Public · Published |
| A later Room has been saved since the last verification | Public · Update pending |

On a temporary delivery failure, keep the saved Room and show that Cells will retry. During the first attempt keep Publishing… visible with the retry message. Report a failed private save separately. If the host cannot accept the private event, never claim a successful save.

## Model and vocabulary

The [lexicon](../../lexicon.md) and [current model](../../domain-model.md) distinguish these responsibilities.

**Sharing.** The Organization owns the Database. Only an administrator can preview, publish or see private status. Check the host-bound Account and full Organization, Database and Table path before any result, including retries. Colleen belongs to Wildflower only. Her request for NCLT’s View gets the same response as for a missing View. Matt succeeds for that exact path. A public reader needs no Account.

**Data.** Split the current Organization aggregate. Keep Organization identity and access separate from one aggregate per Database. For the local demo, keep `CreateOrganization` → `OrganizationCreated` and its creator rule. For the Group Host fixture, bind the preconfigured Organization and administrator through the same access boundary. No new membership history is needed for this example.

- `CreateDatabase` → `DatabaseCreated` starts a Database stream under its Organization. Derive the Database list from these events. No second append to the Organization is needed.
- `CreateTable` → `TableCreated` and `AddRecord` → `RecordAdded` belong to the Database. Preserve Field IDs and the initiating Account. Read the grid from private events. The Default View is built in and identified by the Table path. It needs no creation event.
- Use the Database stream position of the last event affecting Rooms as the View revision. Start with `TableCreated` so an empty View has a revision. A Tenant added later advances the Database without changing Rooms.

**Publishing.** A **Publication** delivers one revision of a View. In 003 one aggregate per View keeps the decision to make it public and the history of its Publications in a single stream. Identify the stream by the full Default View path. Keep the View’s public destination fixed across restarts. The UI and MCP can ask `PreviewPublication` and `GetPublicationStatus` without changing history.

| Command | Decision by the aggregate in Publishing | Event |
| --- | --- | --- |
| `PublishView` from Matt | After authorisation and confirmation, make the View public once. Return the existing decision on a matching retry. | `ViewMadePublic` records the View identity, initial revision, approved Name Field ID, public destination and initiating Account. |
| `RecordPublication` from the trusted consumer | Accept a verified revision at or after the initial revision if it is newer than any completed Publication for this View. | `PublicationCompleted` records which revision was verified at the approved destination. |

Reject unknown targets and impossible future revisions. A repeated or older confirmation cannot move progress backwards. The consumer submits a command through the application. Only the aggregate decides whether to record the event. Keep that command out of the browser and MCP tools.

In [“The fourth Room appears under its own ID”](../../../tests/features/publish-rooms.feature), Matt’s `AddRecord` produces `RecordAdded` in Data. Once the consumer verifies all four Rooms, `RecordPublication` produces a second `PublicationCompleted`. The View’s history still contains just one `ViewMadePublic`. A query compares the View revision with the confirmed revision. Previewing, cancelling, retrying delivery and generating YAML require no new domain events.

## Private history and public output

Use the [storage decision](../../adrs/0007-organization-event-storage.md). The Group Host is NCLT’s PDS. Write the Database and Publication streams as NCLT into NCLT’s repository in the same restricted Space. Keep event history, user identities, grants and unrelated Tables out of the public output. Store the scoped group session and its proof key securely outside disposable consumer state. Use a fixture with access to the private Space and explicit write permission for the public schema and Room collection. See [Group Host authorisation](https://github.com/bluesky-social/group-host/blob/6dbd057ef546ce854e514de7f0bc92aab8c4c956/docs/design/signing-in.md#L31-L69).

**Public contract.** Reserve one collection in NCLT’s public repository for the example View. Bind it by stable identity in the fixture, never by a Table’s display name. A second Table cannot publish into that collection. Use a test namespace such as `test.nclt.room`. Publish the [Lexicon](https://atproto.com/guides/publishing-lexicons) under `com.atproto.lexicon.schema` keyed by the collection name, even when empty. Reuse the identical schema on subsequent deliveries. Schema evolution and DNS discovery are deferred.

Each public record contains only `$type` and the required string `name`. Give it a stable [record key](https://atproto.com/specs/record-key) of type `any` derived from the View identity and record UUID. The key stays the same across Publications. Use a deterministic opaque key so no private path or Name appears in it. Equal Names can have different keys.

The independent reader takes the Group Host URL, NCLT DID and collection name. Read the public schema directly, follow all public record pages and extract each key from its AT URI. Fail on an absent schema, invalid response or incomplete read. A published empty View yields `[]`. Emit a YAML sequence sorted by key with exactly two strings per entry. The ID is unique within this repository and collection. Example with illustrative keys:

```yaml
- id: "a72d"
  name: "Metal studio"
- id: "b04e"
  name: "Wood studio"
- id: "f15a"
  name: "Gallery"
```

## Delivery and recovery

The [002 adapter](../002-emmett-atproto/design.md) supports ordered stream reads and exact-version appends. Extend it only as needed for an Emmett consumer to catch up from committed stream positions. No global event order is assumed.

1. On `ViewMadePublic` or a relevant `RecordAdded`, check the View’s public status and read the approved output at a known revision. Skip private or already confirmed work. Process one delivery at a time per View.
2. Ensure the public Lexicon exists and write missing Room records at their stable keys. Verify the schema, keys and values by reading anonymously. After a lost reply, check what is already there before retrying. Never overwrite unexpected content or confirm incomplete delivery.
3. Send `RecordPublication` for the revision actually verified. If another Room arrived during delivery, the View remains pending until that Room is visible too. Retry transient errors with bounded backoff. An unavailable authorisation must surface as a problem and must never redirect writes to a personal repository.

On restart rediscover public Views and compare each current revision with its last completed Publication before waiting for new events. Catch changes during startup from the positions read. Discarding local indexes and checkpoints must preserve results. Pure replay never writes externally. Only the live consumer performs outstanding work. Public readers may see partial results during delivery. The demonstration checks the complete result after confirmation.

## Approaches and scope

- **Real Group Host with a preconfigured Organization.** Reusing the personal PDS from 002 would cost less setup but would leave Organization writes untested. Exercise the actual private and public repositories under one group DID.
- **Separate aggregates and streams.** A single Organization stream makes authority checks simple but couples unrelated Databases and delivery retries. Separate streams require explicit access checks and progress tracking. Keep one private Space for this single audience.
- **Emmett event consumers.** A scheduled full comparison would be simpler to start with but would repeatedly scan unchanged Views. Consumers follow committed changes and need recovery after interruption. Doing public I/O during a private save would couple the two outcomes.

**Compatibility boundary.** Keep existing memory, SQLite and personal PDS checks. Use fresh isolated stores for 003. Detect legacy mixed streams and leave them intact with a clear explanation that a fresh demo store is required. Do not silently omit old Tables or delete a store. Preserve path validation, case-normalised UUIDs, duplicate Names, conflicting ID rejection and lost-reply recovery. For this single-writer demo, serialise creation checks per Organization against committed IDs across its Databases. Keep exact-version checks within each stream.

## Evidence for approval of the implementation

- Move the [feature](../../../tests/features/publish-rooms.feature) into the shared suite when implementing its steps. Run it directly, through MCP and through React with Playwright, using isolated fakes at the I/O boundaries. Keep the [private Table examples](../../../tests/features/private-table.feature) passing. Capture the confirmation, Public indicator and pending state at desktop and narrow widths.
- Check the exact events in focused model tests. While the first delivery is blocked, expect only `ViewMadePublic` in Publishing, even if Matt retries. After recovery and the fourth Room, expect one `PublicationCompleted` for each verified revision. A Tenant addition leaves this history unchanged. Use the shared scenarios to check status and public output without exposing private events through the UI or MCP.
- In focused MCP tests, inspect the actual summary and answer the form through a test client. Check that only explicit approval starts a Publication. Reject injected approval arguments. Cover refusal, cancellation, missing answers, interrupted requests and clients without form support. Verify the fallback gives directions without writing anything, then complete the same task in the grid.
- Exercise a stale summary, competing confirmations, duplicate Names, a lost public reply, a crash before confirmation, a later Room during delivery and a stale confirmation. Replaying confirmed history makes zero public writes. Check exact YAML bytes on rerun and round-trip Names such as `007` and `Studio: North` as strings.
- Independently run the demonstration on a pinned disposable Group Host with the [group write and read APIs](https://github.com/bluesky-social/group-host/blob/6dbd057ef546ce854e514de7f0bc92aab8c4c956/docs/reference/api.md). Verify private append conflicts, denied access, recovery after restart with a refreshed group session, and anonymous reads with Cells stopped. Inspect the public repository for leaks. Keep sanitised evidence with the [verification report](../../verification.md). A fake or personal PDS alone cannot pass this check.

The builder chooses the local fixture setup, test namespace, key encoding, consumer scheduling and retry timing. The first integration check must establish that the pinned host supports the required private and public operations together. If it fails, report which operation failed before changing the architecture.

Later stories include administrator invitations and handover, user onboarding, private View sharing, private Table projections, editing and additional Fields, configurable Views, unpublishing, migration and portability. See the [story map](../../story-maps/from-source-to-shared-data.md). This experiment uses no real personal data.
