# 008 · Create an Organization locally

**Approved.** Clara creates Wildflower and its first Database. A second installation of Cells can open that Database and identify the Account that created it while the first installation is offline. Wildflower’s Group Host and Clara’s identity provider stay online.

[Story map](../../story-map.yaml) · [008 examples](../../../features/create-organization.feature) · [First Organization and Database](../../../features/private-table.feature) · [Terms](../../lexicon.md)

## What Matt can try

Run the regular Cells application with local services and fictional people. Start where [007](../007-join-cells-locally/verification.md) ends. Today the signed-in home always returns an empty list and the private Table demo supplies its own Account. In 008 the signed-in Account can do the work.

1. Sign in as Clara with email and password. From **No Organizations yet**, choose **Create Organization**, enter **Wildflower** and confirm. Cells assigns a handle behind the scenes. Clara opens Wildflower as its first Organization administrator and sees no Databases.
2. Create **Wildflower Ski Days**. Sign out, restart Cells and sign back in. Open the same empty Database. Try the journey through the browser and through an assistant connected to Clara’s Account.
3. Sign in separately as Bryan using an existing identity. He can create his own Wildflower with the same name. Each sees only their own Organization. Matt’s System administrator role cannot open Clara’s Database, even by ID.
4. Stop the first installation and run the [independent check](#the-independent-check). Leave Bryan joining Clara’s Wildflower for later.

## Which records travel with Wildflower?

**Agreed for 008.** Keep the operator’s records in SQLite. Another provider running the open-source software must be able to understand Wildflower without receiving the previous operator’s list of users or Invitations. Clara only supplies an Organization name. Either sign-in route gives her the same capabilities.

**Agreed division of responsibility**

| Owner | Where | What belongs there |
| --- | --- | --- |
| Cells operator · Identity and Access | 007’s private SQLite file | Invitations, accepted Account IDs and verified DIDs, email submission status. Keep the single-process acceptance checks. |
| Clara | Her personal data server (PDS) | Her AT Protocol identity, handle and authentication. Use the verified DID to recognise her even if her handle changes. |
| Wildflower · Sharing | The Group Host’s built-in `meta` and `members` Spaces | Private Group profile, membership and roles. The Group’s DID identifies its repository. Current roles and Space policy govern access. |
| Wildflower · Sharing and Data | Wildflower’s own repository in a third, private Space | The Organization’s Cells ID, name, who created it and the Database events. Keep separate streams following [ADR 0007](../../adrs/0007-organization-event-storage.md). |
| Running installation | Local storage and memory | Rebuildable lists, setup progress and protected connection details. Sessions end with the process. Keep credentials separate from events and out of logs, assistant responses and URLs shown to users. |

For example, the operator knows where it sent Clara’s Invitation. Wildflower needs to know which Account created its Database. Record the Account ID and verified personal DID together once when Clara creates Wildflower. Only administrators and apps they authorise to read that history can see the association through Cells. This lets those readers connect that Account to other uses of the same DID. Leave email, handles, passwords and Invitation details out. A Space controls access, and its host can still read the records.

## Approaches

**Operator storage.** A separate private Space for the Cells operator could help another operator rebuild the service. It would also require setting up another identity, controlling access to all Invitations and checking uniqueness across concurrent acceptances. Matt chose SQLite for 008. The [existing store](../../../packages/storage/src/sqlite.ts) remains authoritative for registration. Losing that file would affect sign-in at that installation.

**Group creation.** Use [`provisionGroup`](https://github.com/bluesky-social/group-host/blob/538c4f5cf3e0977852679e29f6ca2b3e53e52b13/docs/design/signing-in.md#apps-that-start-groups) on our own host. It creates the Group for Clara and gives Cells initial permission to act for it in one request. The operator must register Cells explicitly. The [Rooms setup](../../../demo/provision.mjs) uses `createGroup` followed by a separate approval. That works without the special registration. Both can hide the mechanics from Clara. Neither creates the Database Space automatically. These are Group Host specific operations. Keep them behind an [adapter](../../adrs/0004-isolate-io.md).

**Identifiers.** Keep independent Cells UUIDs. Using DIDs as internal IDs would avoid a lookup but would tie every historical reference to that identity. Keeping the link only in 007’s SQLite file would make attribution depend on the original operator. The private association is evidence about the past. It never grants access or automatically links Accounts across installations.

## From sign-in to a private Space

1. Keep ordinary sign-in as in 007. Creating an Organization requires additional proof from the person’s own PDS. Obtain proof for the intended Group Host and operation, bound to the initiating session, verified DID and creation request. Ask for [specific provider permissions](https://atproto.com/specs/permission) when needed. An external provider may ask for consent. For an assistant, use the signed-in browser for any required consent. A refusal, cancellation or different identity stops the request before creation.
2. Allow the exact setup client on local Group Host 0.15.0. Have the host check both the application and the person. Make Clara the first admin, membership invite-only and the profile private. Generate an opaque handle independent of both names and email. Assume that outsiders can learn the Group DID and handle. Verify they cannot read Wildflower’s name, membership, creator or history.
3. Ask only for permission to create the Cells Space. Create it unlisted with public reads disabled and access limited to the admin role. End the setup grant. Obtain separate permission to read and append Cells events there. Check the returned Group, member and permissions. Keep public writes out of this grant. A grant is the permission the host has given this app to act for this Group.
4. Save the protected connection for this exact Account and Group. Check the current session, Group, member and permitted action on each operation. A local index can locate a Group. It cannot authorise a read. If access is revoked, stop serving cached data and require fresh authorisation. Signing out clears the corresponding browser or assistant session. Never let an unrelated session reuse Clara’s connection.

**First technical check for the builder.** Prove the two grants and private read with the real local host before connecting the screens. [007’s external sign-in](../../../packages/host/src/identity-oauth.ts) requests identity only. Verify the additional provider permissions and how the local host resolves an external DID. Run automated tests with a seeded existing identity, then check a real Bluesky sign-in separately with an authorised tester. Keep Group writes local. If the provider refuses the local setup, record what failed and bring the choice back to Matt. A seeded identity alone cannot establish Bluesky support.

## Commands, history and access

Use the [same application](../../adrs/0001-share-one-application-package.md) for browser and MCP. The server derives the Account from the session. Names must contain a non-whitespace character. Different requests can use the same name. Both clients retain the same generated request ID when retrying an operation.

- **Identity and Access** continues to derive the Account from `InvitationAccepted`. No new registration event. Keep login authority separate from the historical identity recorded by Wildflower.
- **Sharing** handles `CreateOrganization`. Reserve the Organization UUID for this Account and name before contacting the host. Once setup succeeds, append one `OrganizationCreated` to the Organization stream in the private Space. Extend the existing ID, name and creator Account ID with the creator’s verified DID for new Group-backed Organizations. Require the event and working access before showing Wildflower in `ListOrganizations`. Keep the original creator-only check for older local demos. For Group-backed Organizations require current admin access and a matching authenticated Account in 008.
- **Data** handles `CreateDatabase` in its own Database stream. Keep `DatabaseCreated` with the Database ID, Organization ID, name and initiating Account ID. Use the [existing queries](../../../packages/application/src/queries.ts). Opening the first Database means selecting it from `ListDatabases` and seeing its name and an empty list from `ListTables`. Publishing stays unchanged.

Replay [stored events](../../adrs/0003-use-emmett.md) without calling setup again. Old `OrganizationCreated` events lack a DID and still load. Never infer a missing creator link from the current administrator. If the evidence is missing or inconsistent, report the recorded Account ID and leave the personal identity unconfirmed.

### When setup stops halfway

Keep durable setup progress on the operator side across restarts. Serialise the same request. A completed retry returns the original ID after checking access. Reject a changed name or Account for the same ID without disclosing private details. If the host may have created a Group, never issue another creation for that request. Recheck any known Group and committed event. Return success only on an exact, verified match.

If the Space could not be created or the result is uncertain, tell Clara setup could not finish and keep the incomplete Organization off her home screen. End any temporary permission we can still reach. Do not delete a Group or guess based on its name. Leave repair for later. If an established Organization is temporarily unreachable, report it unavailable and preserve its identity.

## The independent check

Have Clara authorise a separate read-only connection for the second installation. Stop the first installation. Start a clean process running the same Cells code with an empty local store and no example data. Give it the Group Host address, Group DID, Space location and that connection. It gets no original SQLite file, Account directory, setup journal, original app credentials, expected names or Cells IDs.

Run this check through a test harness. Use the Group Host’s permission for the read and the same event decoding and queries as the application. Keep this separate from account registration. The reader must never impersonate the Account it discovers in the history.

Read the Organization and Database streams, open the empty Database and report their IDs, names and the creator Account ID. Look up that ID in the Organization’s private history to find the recorded DID. An external test compares these results with the originals. Vary IDs and names, verify that reads made without permission fail, and check that the reader cannot write. Repeat with the historical DID missing. The identity must remain unconfirmed even though Clara granted access.

This demonstrates that a second copy of Cells can interpret Wildflower on the same host. It does not demonstrate signing Clara into a new provider, moving the Group, disaster recovery or compatibility with unrelated software.

## Evidence for review

- Exercise the [examples](../../../features/create-organization.feature) and reused creation scenario through the [shared drivers](../../../packages/acceptance/README.md). Use application setup for Givens. Check the real providers separately. Test simultaneous retries, lost replies, interrupted setup, identity switches, denied reads and revoked access.
- On Matt’s Mac, use Docker Compose to start a local PDS, identity directory, Group Host and Mailpit. Seed fictional identities outside the application. Verify that ordinary stop and start preserves the services’ state, access and IDs. Make reset explicit. Record the Mac, real Bluesky and independent results separately, including any unverified steps.
- The builder chooses storage layout for progress and indexes, provider libraries, launcher and test harness. Keep the old demos working. Use only fictional records until [E6](../../discovery/experiments.md#e6--can-other-tools-and-hosts-honour-the-rules-h11-h12-h17) passes.

Later decisions include member invitations, multiple identities, independent hosting, backup and recovery, and whether the operator should have its own Space.
