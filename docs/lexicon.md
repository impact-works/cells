See the [executable examples](../features) for current behaviour and the [story map](story-map.yaml) for proposals. *Planned* means beyond the local demos. Add a term when an example needs it or people use the same word differently.

# Data

A spreadsheet grid shows records as rows and Fields as columns.

Within a Database, [Table, Field and record IDs must be distinct](../packages/application/tests/application.test.ts#L220-L239) from one another and from the Database and Organization IDs. [Two Databases can use the same record ID](../packages/application/tests/application.test.ts#L404-L418) and store different values.

- **Create** — Bring something into existence with its own identity, such as a Table in a Database.
- **Open** — Access a Database or Table to see its contents.
- **Edit** — Change the value in a Cell, including clearing it.
- **Database** — Related Tables owned by one Organization.
- **Table** — Records in a Database that share the same Fields.
- **Record** — An item with its own identity, even when names repeat.
- **Field** — A named part of a Table that defines the type of value each record can hold there.
- **Cell** — Where a record meets a Field.
- **View** — A selection of records and Fields, potentially including values calculated across Tables.
- **Default View** — The built-in View of every record and Field in a Table.
- **Primary field** — The Text Field that labels a record, currently **Name**.
- **Link** (planned) — A relationship between records, editable and navigable from either end through a linked record Field.
- **Unlink** (planned) — Remove a Link and keep both records.

# Identity and Access

Identity and Access covers joining Cells and signing in. In the [Join demo](demos/join-cells.md), people accept an Invitation to create an Account. The private Table and Rooms demos supply the Account. [Sharing](#sharing) determines what that Account can do in each Organization.

- **Account** — The identity Cells checks for access to Organizations, tied to one verified AT Protocol DID in [007](story-map.yaml).
- **System administrator** — Someone authorised to administer Cells itself, including inviting people to the pilot through MCP.
- **Invitation** — A personal offer to join Cells that grants no access to any Organization.

# Sharing

In the [Organization demo](demos/organizations.md), the creator becomes the first administrator of a private Group. The [private Table demo](iterations/001-first-private-table/design.md) makes the creator administrator. The [Rooms demo](iterations/003-publish-the-rooms-view/design.md) supplies both Organization and administrator.

- **Organization** — Owns Databases independently of who administers it.
- **Organization administrator** — Someone authorised to manage all of an Organization’s Databases and decide who can access them.
- **Permission** — What someone may see or change.
- **Share** (planned) — Let a person, Organization or group read or edit selected data, down to one cell.

# Publishing

Sharing determines who may publish a View. Anyone can read published Rooms without an Account.

- **Preview** — See what publishing a View would make public without making it public.
- **Publish** — Make a View available as public AT Protocol records that other applications can read independently of Cells.
- **Publication** — Delivery of one View revision to its audience. After approval, Cells delivers updates automatically.

# AT Protocol

These terms come from [AT Protocol](https://atproto.com/guides/overview) and [Atmosphere Groups](https://atmospheregroups.org/spec/). The default demo stores history locally. The [002 adapter](iterations/002-emmett-atproto/design.md) stores private events in a Space.

- **Record** — A typed document in an account’s repository.
- **Lexicon** — The [schema language](https://atproto.com/specs/lexicon) for records and messages.
- **Space** — Records under [common access rules](https://atproto.com/guides/spaces), potentially spanning several accounts’ repositories.
- **Group** — A community with its own identity and membership. Roles can grant access to different Spaces.
- **Group Host** — The service that hosts a Group’s repository, checks membership and enforces the rules for each Space.
- **Grant** — Permission the Group Host gives an application to act for a Group within specific limits. In [008](iterations/008-create-an-organization-locally/design.md), Cells uses separate grants for setup, everyday access and independent reading.
