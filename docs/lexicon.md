See the [executable examples](../features) for current behaviour and the [story map](story-map.yaml) for proposals. *Planned* means beyond the local application. Add a term when an example needs it or people use the same word differently.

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
- **Default View** — The built-in View of every record and Field in a Table. It takes the full Table name.
- **Primary field** — The Text Field that labels a record, currently **Name**.
- **Link** (planned) — A relationship between records, editable and navigable from either end through a linked record Field.
- **Unlink** (planned) — Remove a Link and keep both records.

# Identity and Access

Identity and Access covers joining Cells and signing in. People normally accept a System invitation to create an Account. [Sharing](#sharing) determines what that Account can do in each Organization.

- **Account** — The identity Cells checks for access to Organizations, tied to one verified AT Protocol DID in [007](story-map.yaml).
- **System operator** — Someone authorised to run a Cells installation and manage System invitations, with no automatic access to any Organization’s private data. In [010](iterations/010-connect-an-assistant-over-http/design.md), the operator gets an ordinary Account on first sign-in without needing a System invitation.
- **Assistant connection** — Authorisation for an assistant to act as one Account with its current Permissions. It survives browser sign-out and server restarts until the person disconnects it or it expires.
- **System invitation** — A personal offer to create an Account on a Cells installation without granting membership in any Organization.

# Sharing

The creator of an Organization becomes its first administrator. Cells creates a private Group for the Organization.

- **Organization** — Owns Databases independently of who administers it.
- **Organization administrator** — Someone authorised to manage all of an Organization’s Databases and decide who can access them.
- **Organization invitation** (planned) — A personal offer to become a member of a particular Organization.
- **Permission** — What someone may see or change.
- **Share** (planned) — Let a person, Organization or group read or edit selected data, down to one cell.

# Publishing

Sharing determines who may publish a View. Anyone can open a published View without an Account. Each published View has a [public record](../lexicons/social.cells.view.json) identifying its publisher and its own row Collection and Lexicon.

- **Preview** — See what publishing a View would make public without making it public.
- **Publish** — Make a View available as public AT Protocol records that other applications can read independently of Cells.
- **Publication** — Delivery of one View revision to its audience. After approval, Cells delivers updates automatically.

# AT Protocol

These terms come from [AT Protocol](https://atproto.com/guides/overview) and [Atmosphere Groups](https://atmospheregroups.org/spec/). Cells stores private events in the Organization’s Space.

- **DID (Decentralized Identifier)** — A [persistent identifier](https://atproto.com/specs/did) for a person’s or Organization’s AT Protocol account that stays the same when they change handles or hosting providers.
- **PLC (Public Ledger of Credentials)** — A [directory](https://web.plc.directory/) that resolves `did:plc` identifiers to their current public keys and service addresses.
- **PDS (Personal Data Server)** — A [server](https://atproto.com/guides/glossary) that hosts an AT Protocol account and its repository.
- **Repository** — An account’s [store of records](https://atproto.com/specs/repository), identified by the account’s DID and organised into Collections.
- **Collection** — A [group of records](https://atproto.com/guides/glossary#collection) of the same type in one Repository, named by the NSID of that record type.
- **Record** — A typed document in an account’s repository.
- **Lexicon** — The [schema language](https://atproto.com/specs/lexicon) for records and messages.
- **NSID (Namespaced Identifier)** — A [name](https://atproto.com/specs/nsid) for a record type or other Lexicon definition, formed from a reversed domain name and a local name such as `post` in `app.bsky.feed.post`.
- **Space** — Records under [common access rules](https://atproto.com/guides/spaces), potentially spanning several accounts’ repositories.
- **Group** — A community with its own identity and membership. Roles can grant access to different Spaces.
- **Group Host** — The service that hosts a Group’s repository, checks membership and enforces the rules for each Space.
- **Grant** — Permission the Group Host gives an application to act for a Group within specific limits. In [008](iterations/008-create-an-organization-locally/design.md), Cells uses separate grants for setup, everyday access and independent reading.
