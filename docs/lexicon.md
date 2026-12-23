This draft collects the words we use to build Cells. Look up a word in its context or see how the concepts fit together in the [domain model](domain-model.md). Propose a new term when a real example needs it or two people use the same word differently.

# Data

People organise data in tables and link records across them. A spreadsheet is one way to work with that data. Its grid shows records as rows and fields as columns.

- **Database** — A set of related tables that people work with together.
- **Table** — A collection of records that share the same fields.
- **Record** — An item in a table that keeps its identity when someone edits it or sorts the grid.
- **Field** — A named part of a table that determines what kind of value each record can hold there.
- **Cell** — The place where one record meets one field.
- **View** (planned) — A way of presenting selected records and Fields, which can later include values calculated from several Tables.
- **Default View** (planned) — The built-in View of a Table showing all its records and Fields.
- **Primary field** — The Text field whose current value labels a linked record. It starts as **Name** and can be renamed.
- **Link** — A relationship between records that people can follow or edit from either end through a linked record field.
- **Unlink** — To remove a link while keeping both records.

# Sharing

Sharing determines who can see or change data. Publishing determines which data other applications can read and in what form. Hiding a field in one view leaves everyone’s permissions unchanged.

- **Organization** — An organisation that can own data and give or receive access in its own name, even as its members change.
- **Share** — To give a person, Organization or group permission to read or edit selected data, down to a single cell.
- **Permission** — What someone may see or change.

# Publishing

Data supplies the View. Sharing determines who may publish it. Publishing keeps the public records up to date.

- **Publish** (planned) — To make a View available as public AT Protocol records that other applications can read independently of Cells.
- **Publication** (planned) — The delivery of a particular revision of a View to its audience. Once a View is public, Cells handles subsequent Publications automatically.

# AT Protocol

[AT Protocol](https://atproto.com/guides/overview), or *atproto*, lets applications exchange data. [Atmosphere Groups](https://atmospheregroups.org/spec/) builds on Spaces so several applications can use the same group membership.

- **Record** — A typed document stored in an account’s repository.
- **Lexicon** — The [schema language](https://atproto.com/specs/lexicon) applications use to describe the records and messages they exchange.
- **Space** — A set of records governed by [common access rules](https://atproto.com/guides/spaces) that can span several accounts’ repositories.
- **Group** — A community with its own identity and membership, where roles can grant access to different Spaces.
