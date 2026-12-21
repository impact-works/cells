# From source data to shared data

**Draft story map.** Each card names something a person can do with Cells. The labels show which example uses each story. In the first iteration, both examples cover setting up a Database and entering records by hand. The 606 example continues through publication from prepared Views.

![Story map with five activities across the top and stories grouped into the proposed first iteration, follow-ons, and deferred cards. Each card is marked Wildflower, 606, or both.](from-source-to-shared-data.png)

<details>
<summary>Text version of the story map</summary>

### Proposed first iteration

#### Set up

- Create an Account (Wildflower)
- Create an Organization (Wildflower, 606)
- Create a Database (Wildflower, 606)

#### Shape the Database

- Define Tables and Fields (Wildflower, 606)
- Add a record to a Table by hand (Wildflower, 606)
- Link records across Tables (Wildflower, 606)

#### Choose who sees what

- Publish a View (606)

#### Use the changes

- Use published records in another application (606)

### Proposed follow-ons

#### Bring in records

- Connect a source for new records (Wildflower)

#### Shape the Database

- Apply field mappings and Links to incoming records (Wildflower)

#### Choose who sees what

- Update published records when a View changes (606)

#### Use the changes

- See new records in an existing View (Wildflower)
- Refresh an external application when published records change (606)

### Deferred from the first iteration

#### Set up

- Invite an Organization administrator (Wildflower)

#### Bring in records

- Import records from a spreadsheet (Wildflower)
- Add existing records to a Table (606)

#### Choose who sees what

- Configure which records and fields a View shows (Wildflower, 606)
- Share a View with invited people (Wildflower, 606)

#### Use the changes

- Edit a record through a shared View (Wildflower, 606)
- See changes to a shared record (Wildflower)

</details>

## Example slices

Wildflower Ski Days is fictional. The 606 Arts Space workflow is an illustrative design for [the 606 website](https://github.com/nclt-ca/606-arts-website).

**Wildflower · First iteration.** Colleen signs up by email, creates Wildflower and sets up the **Wildflower Ski Days** Database. She defines the **Kids** and **Seasons** Tables and their Fields. She enters `2026–2027` as a Season, types a child’s name into a new row in **Kids** and leaves the date of birth blank. When she reopens the View, she can see the new Kid and link them to the Season.

**606 · First iteration.** Matt creates NCLT and the **606 Arts Space** Database. He defines the **Rooms** and **Tenants** Tables and enters a sample Room and Tenant by hand. He links them, marks the Room as rented and records whether the Tenant opted in to publication. He previews and publishes the prepared **Rooms** and **Organizations in the building** Views. For the first demonstration, the Views come with the example so Matt can select and publish them. On demand, GitHub reads the public AT Protocol records, regenerates the YAML, and builds the Hugo site.

**Deferred examples.** Colleen invites Bryan as an Organization administrator, imports the ski hill’s Excel workbook and invites parents to **Ski Days Parents 2026–2027**. A parent corrects a record in the shared View, and both coordinators see the update. For 606, Matt brings in the existing room and tenant records from the website, configures what the public Views show and shares a **Tenants** View so each tenant can edit their own profile.

**Wildflower · Follow-on.** With access from the ski hill, Colleen connects Microsoft Forms. New responses use the agreed field mapping and Season. The resulting Kids appear in the same private season View, where Colleen can see and correct them.

**606 · Follow-on.** Changes to the published Views, including withdrawn consent, update NCLT’s public records. The YAML generation and Hugo build run automatically when the published data changes.

## Rules for the examples

- Everyone works through **Views**. Administrators can also add or change Tables, Fields, field types, and Links, and configure Views and access. In the deferred invitation story, Bryan gets access to Wildflower’s Databases when he becomes an Organization administrator, including any Databases created later.
- At Wildflower, coordinators manage Season links and unknown dates of birth can stay blank. In the deferred sharing story, parents can see and edit the allowed fields for any Kid linked to `2026–2027`. Parent access is scoped to the invited group and the season.
- In 606’s deferred sharing story, invited tenants can see the other tenant profiles and edit their own. The public **Organizations in the building** View includes current tenant organizations that opted in, with the details they agreed to share. The public **Rooms** View includes every room’s name, square footage, rental rate, and short-term or long-term designation. A rented room shows a linked tenant when that tenant opted in, or **Rented** when the tenant stays private. If a tenant withdraws consent, its public entry and room link disappear, and the room still shows **Rented** while occupied.
- **Import** brings in existing data once. An **Integration** brings in new form responses. **Publish** makes the selected View output available as AT Protocol records. The 606 build reads those public records. It can run from GitHub without a GitHub Integration in Cells.
- The proposed default is Cells-managed hosting with private working records in AT Protocol Spaces. People can sign up and accept invitations by email. Start with fictional data and follow the [private-data verification decision](../DECISIONS.md#design-choices) before a trial with real private records.

## Open for discovery

- **Wildflower.** How can Colleen spot and resolve a child who appears twice, especially when the initial workbook and the live form overlap? Which fields should parents be able to edit beyond name and date of birth?
- **606.** Who marks a Room as rented and links its current tenant? Lease records and date-based publication are outside this example for now. How should Matt bring in the room and tenant information already on the website?
- **Both.** The map leaves Excel workbook sync and the mechanism that triggers a 606 rebuild open.
