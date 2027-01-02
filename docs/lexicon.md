Look up each term in the context that uses it. The [executable examples](../features) show what Cells does today. Terms marked *vision* describe capabilities outside the current application. Add a term when an example needs it or people use the same word differently.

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
- **View** — A selection of records and Fields, potentially including values calculated across Tables. Today each Table has just its Default View.
- **Default View** — The built-in View of every record and Field in a Table. It takes the full Table name.
- **Primary field** — The Text Field that labels a record, currently **Name**.
- **Link** (vision) — A relationship between records, editable and navigable from either end through a linked record Field.
- **Unlink** (vision) — Remove a Link and keep both records.

# Identity

Identity covers joining Cells, signing in and authorising an assistant to act for an Account. [Sharing](#sharing) determines what that Account may do in each Organization.

- **Account** — A person’s identity on a Cells installation. Today each Account has its own Cells ID and one verified AT Protocol DID.
- **System operator** — Someone authorised to run a Cells installation and manage System invitations, with no automatic access to any Organization’s private data. The operator gets an ordinary Account on first sign-in without needing a System invitation.
- **Assistant connection** — Authorisation for an assistant to act as one Account with its current Permissions. It survives browser sign-out and server restarts until the person disconnects it or it expires.
- **System invitation** — A personal offer to create an Account on a Cells installation without granting membership in any Organization.

# Sharing

Sharing determines who may see, change or publish an Organization’s data. Today the creator is the only administrator and cannot give another Account access to the Organization’s private Databases.

- **Organization** — Owns Databases independently of who administers it. Cells creates a private Group for each Organization.
- **Organization administrator** — Someone authorised to manage all of an Organization’s Databases and decide who can access them.
- **Organization invitation** (vision) — A personal offer to become a member of a particular Organization.
- **Permission** — What someone may see or change.
- **Share** (vision) — Let a person, Organization or group read or edit selected data, down to one Cell.

# Publishing

Sharing determines who may publish a View. Anyone can open a published View without an Account. Each published View has a [public record](../lexicons/social.cells.view.json) identifying its publisher and its own row Collection and Lexicon.

- **Preview** — See what publishing a View would make public without making it public.
- **Publish** — Make a View available as public AT Protocol records that other applications can read independently of Cells.
- **Publication** — Delivery of one View revision to its audience. After approval, Cells delivers updates automatically.

# AT Protocol

These terms come from [AT Protocol](https://atproto.com/guides/overview) and [Atmosphere Groups](https://atmospheregroups.org/spec/). Hosted Cells keeps Database and Publication history in the Organization’s private Space.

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
- **Grant** — Permission the Group Host gives an application to act for a Group within specific limits. Cells uses separate Grants for setup, everyday access, independent reading and publishing each View.
