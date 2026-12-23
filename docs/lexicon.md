Look up a word in its context or see how the concepts fit together in the [domain model](domain-model.md). Entries marked *planned* describe work beyond the local demo. Propose a new term when a real example needs it or two people use the same word differently.

# Data

People organise data in Tables. A spreadsheet is one way to work with that data. Its grid shows records as rows and Fields as columns.

- **Database** — A collection of related Tables owned by one Organization.
- **Table** — A collection of records in a Database that share the same Fields.
- **Record** — An item in a Table with its own identity, even when another record has the same name.
- **Field** — A named part of a Table that determines what kind of value each record can hold there.
- **Cell** — The place where one record meets one Field.
- **View** — A way of presenting selected records and Fields, which can later include values calculated from several Tables.
- **Default View** — The built-in View of a Table showing all its records and Fields.
- **Primary field** — The Text Field that supplies a record’s label, currently called **Name**.
- **Link** (planned) — A relationship between records that people can follow or edit from either end through a linked record Field.
- **Unlink** (planned) — To remove a Link while keeping both records.

# Sharing

Sharing determines who can see or change data. Publishing determines which data other applications can read and in what form. In the [private Table demo](iterations/001-first-private-table/design.md), the creator administers the Organization. In the [Rooms demo](iterations/003-publish-the-rooms-view/design.md), the host supplies a preconfigured Organization and administrator. Anyone can read the published Rooms without an Account.

- **Account** — The identity Cells uses to determine which Organizations a person can access.
- **Organization** — An organisation that owns Databases in its own name, even as the people who administer it change.
- **Permission** — What someone may see or change.
- **Share** (planned) — To give a person, Organization or group permission to read or edit selected data, down to a single cell.

# Publishing

Data supplies the View. Sharing determines who may publish it. Publishing keeps the public records up to date.

- **Publish** — To make a View available as public AT Protocol records that other applications can read independently of Cells.
- **Publication** — The delivery of a particular revision of a View to its audience. Once a View is public, Cells handles subsequent Publications automatically.

# AT Protocol

These terms belong to [AT Protocol](https://atproto.com/guides/overview) and [Atmosphere Groups](https://atmospheregroups.org/spec/). The default demo stores history locally. The [002 adapter](iterations/002-emmett-atproto/design.md) stores private events in a Space.

- **Record** — A typed document stored in an account’s repository.
- **Lexicon** — The [schema language](https://atproto.com/specs/lexicon) applications use to describe the records and messages they exchange.
- **Space** — A set of records governed by [common access rules](https://atproto.com/guides/spaces) that can span several accounts’ repositories.
- **Group** — A community with its own identity and membership, where roles can grant access to different Spaces.
