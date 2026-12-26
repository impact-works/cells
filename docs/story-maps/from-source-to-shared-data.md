# From source data to shared data

**Draft story map.** The original first iteration proposal shows the wider editing journey. [001](../iterations/001-first-private-table/design.md) delivered the first private Table and [002](../iterations/002-emmett-atproto/design.md) tested private event storage. [003](../iterations/003-publish-the-rooms-view/design.md) published the 606 Rooms View. [005](../iterations/005-edit-a-cell/design.md) connects **Edit a record by hand** to automatic updates in the same public View, using only the Name Field.

![Story map with five activities across the top and stories grouped into the original proposal, iteration 003, follow-ons and deferred cards. Each card is marked Wildflower, 606, or both.](from-source-to-shared-data.png)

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
- Change a Field’s type (Wildflower, 606)
- Link records across Tables (Wildflower, 606)
- Create a record while linking it (Wildflower, 606)
- Edit a record by hand (Wildflower, 606)

### 003 · Publish the Rooms View

#### Choose who sees what

- Publish a View (606)
- Update published records when a View changes (606)

#### Use the changes

- Use published records in another application (606)

### Proposed follow-ons

#### Bring in records

- Connect a source for new records (Wildflower)

#### Shape the Database

- Apply field mappings and Links to incoming records (Wildflower)

#### Use the changes

- See new records in an existing View (Wildflower)
- Refresh an external application when published records change (606)

### Deferred from the first iteration

#### Set up

- Invite an Organization administrator (Wildflower)
- Hand over administration of an Organization (Wildflower, 606)

#### Bring in records

- Import records from a spreadsheet (Wildflower)
- Add existing records to a Table (606)

#### Shape the Database

- Choose a non-Text type for the Primary field (Wildflower, 606)
- Use additional Field types (Wildflower, 606)

#### Choose who sees what

- Configure which records and fields a View shows (Wildflower, 606)
- Share a View with invited people (Wildflower, 606)
- Share current values without sharing record history (Wildflower)

#### Use the changes

- Edit a record through a shared View (Wildflower, 606)
- See changes to a shared record (Wildflower)
- Learn when someone makes a View public (606)
- Read current Table records in an authorised app (606)
- Take an Organization’s data to another host (Wildflower, 606)

</details>

## Example slices

Wildflower Ski Days is fictional. The 606 Arts Space workflow is an illustrative design for [the 606 website](https://github.com/nclt-ca/606-arts-website).

**606 · Iteration 003.** Matt adds Metal studio, Wood studio and Gallery to the **Rooms** Table in NCLT’s **606 Arts Space** Database. Cells reads the Table from private events in a Space on the PDS. A public reader sees no Rooms.

Matt publishes the **Default View** once. Cells publishes its AT Protocol Lexicon and one public record per Room under NCLT’s identity on the Group Host. **Name** is the only Field. With Cells stopped, an independent script reads the public records and generates YAML with a stable ID and Name for each Room. Matt starts Cells again and adds Pottery studio. Cells updates the public View automatically. The next run of the script after that update yields all four Rooms exactly once, with the original three IDs unchanged. Other Tables and the event history stay private. See the [003 design](../iterations/003-publish-the-rooms-view/design.md).

**606 · Deferred in-app notifications.** For example, Sarah makes the **Rooms** View public while Matt edits Gallery. Cells tells Matt “Sarah made the Rooms View public” so he knows anyone can read the Names. The notice may arrive after he saves and still matters if he discards his draft. Revisit a shared notification projection from selected events with this story.

**Deferred private Table projection.** Revisit storing current Table records in a Space when an authorised app needs to read them directly without replaying Cells events.

**Deferred data portability.** If NCLT chooses another provider, an administrator can take its data there and verify that the records and Links still work. Colleen can set up Wildflower and invite people by email without choosing a host or learning AT Protocol.

**Wildflower · First iteration.** Colleen signs up by email, creates Wildflower and sets up the **Wildflower Ski Days** Database. She defines **Kids** and **Seasons**, enters `2026–2027` as a Season and links Sam to it. After entering a few names, she adds a Text Field called **DOB** and renames it **Date of Birth**. The new cells start blank.

Colleen enters `2017-04-09` for Jo, types `Ask parent` for Lee and leaves Sam’s cell blank. When she changes the Field to Date, Cells warns that one value would be cleared. If she cancels, the Field stays Text and all values stay as entered. If she confirms, Jo’s value becomes a date, Lee’s cell clears and Sam’s stays blank. Later, Colleen fills in Sam’s birth date. When she reopens **Kids**, Sam has a birth date and the same Season.

**606 · First iteration.** Matt creates NCLT and starts with an empty **606 Arts Space** Database. He defines the **Rooms** and **Tenants** Tables himself. He renames their **Name** Fields to **Room name** and **Tenant name**, then adds Fields for square footage, rental rate and rental term to **Rooms**. He enters a sample Room and Tenant by hand. He changes **Square footage** from Text to Number. The text `450` becomes the number `450` without a warning. He links the Room and Tenant, then corrects the Tenant’s name in **Tenants**. When he reopens **Rooms**, the Link shows the corrected name.

**Deferred examples.** Colleen invites Bryan as an Organization administrator, imports the ski hill’s Excel workbook and invites parents to **Ski Days Parents 2026–2027**. A parent corrects a record in the shared View, and both coordinators see the update. For 606, Matt brings in the existing room and tenant records from the website, configures what the public Views show and shares a **Tenants** View so each tenant can edit their own profile.

**Deferred administrator handover.** When Colleen leaves Wildflower, Bryan can still open the Ski Days Database and add records. At NCLT, the published Rooms View keeps updating when the administrator who first published it leaves. Work out how to handle the handover alongside administrator invitations.

**Wildflower · Deferred access to history.** Colleen corrects a child’s date of birth before inviting a parent. The parent can read the corrected date through the shared View. The invitation gives them no access to earlier values or the underlying events, even through another AT Protocol app.

**Deferred Field types.** Colleen could use a Date as the Primary field for a Table of ski days, or Matt could use a Number for room numbers. Separately, candidates for additional Field types include Checkbox, Single select, Multiple select and Currency. For example, Colleen could track returned permission slips with a Checkbox and Matt could enter rental rates as Currency.

**606 · Deferred publication.** Matt records rental status and each Tenant’s publication choice. He previews and publishes the **Rooms** and **Organizations in the building** Views. On demand, GitHub reads the public AT Protocol records, regenerates the YAML and builds the Hugo site.

**Wildflower · Follow-on.** With access from the ski hill, Colleen connects Microsoft Forms. New responses use the agreed field mapping and Season. The resulting Kids appear in the same private season View, where Colleen can see and correct them.

**606 · Follow-on.** Changes to the published Views, including withdrawn consent, update NCLT’s public records. The YAML generation and Hugo build run automatically when the published data changes.

## Rules for the examples

- The first iteration supports four Field types — **Text**, **Number**, **Date** and **Linked record**. Checkbox, Single select, Multiple select and Currency are out of scope.
- Every Linked record Field allows multiple Links in both directions. Adding a Link preserves existing Links. The first iteration has no setting to limit a Field to one Link.
- A person can create a record in the linked Table directly from a Linked record Field. Searching alone leaves both Tables unchanged. Choosing **Create** uses the text they typed as the new record’s Primary field value and links the new record to the one they are editing.
- At Wildflower, Colleen types `2027–2028` in Sam’s **Seasons** Field. That Season is missing, so she chooses **Create “2027–2028”**. Sam now has both Seasons. The new Season lists Sam in **Kids**. When Colleen links Jo to the same Season, she can pick the existing record.
- At 606, Matt can use Number for **Rental rate** and Text for **Rental term**. From a shared studio’s **Tenants** Field he creates a second Tenant by name. The studio now shows both Tenants. Each Tenant’s **Rooms** Field includes the studio alongside any other Rooms they rent.
- Each Table starts with a [Primary field](../domain-model.md#record-identity-and-labels) called **Name**. Administrators can rename it. Its type stays Text throughout the first iteration.
- Administrators can add and rename Fields after entering records and change the type of any other Field. Adding a Field leaves existing rows intact with a blank cell in the new Field. Renaming keeps the Field’s identity and values.
- Follow [Airtable’s field conversion model](https://support.airtable.com/articles/2361876459-field-type-overview) for incompatible values. Change the existing Field in place, convert compatible values and leave blanks blank. If any nonblank values cannot convert, warn before applying the change. Confirming clears only those incompatible cells. Cancelling leaves the type and all values unchanged. Apply the same rule through the [UI and MCP](../adrs/0001-share-one-application-package.md). The affected-cell count in the Wildflower example is a proposed detail for Cells.
- Everyone works through **Views**. Administrators also manage Tables, Fields and Links and configure Views and access. In the deferred invitation story, Bryan gets access to Wildflower’s Databases when he becomes an Organization administrator, including any Databases created later.
- At Wildflower, coordinators manage Season links and unknown dates of birth can stay blank. In the deferred sharing story, parents can see and edit the allowed fields for any Kid linked to `2026–2027`. Parent access is scoped to the invited group and the season.
- In 606’s deferred sharing story, invited tenants can see the other tenant profiles and edit their own. The public **Organizations in the building** View includes current tenant organizations that opted in, with the details they agreed to share. The public **Rooms** View includes every room’s name, square footage, rental rate, and short-term or long-term designation. A rented room shows a linked tenant when that tenant opted in, or **Rented** when the tenant stays private. If a tenant withdraws consent, its public entry and room link disappear, and the room still shows **Rented** while occupied.
- **Import** brings in existing data once. An **Integration** brings in new form responses. **Publish** makes the selected View output available as AT Protocol records. The 606 build reads those public records. It can run from GitHub without a GitHub Integration in Cells.
- The design assumes Cells runs its own PDS and Group Host. Cells handles hosting and private Spaces behind the scenes. People can sign up and accept invitations by email. Start with fictional data and follow the [private-data verification decision](../DECISIONS.md#design-choices) before a trial with real private records.

## Open for discovery

- **Wildflower · Record history.** Should the current records for a shared View live in a separate AT Protocol Space from the private event history? Who needs access to that history?
- **Wildflower.** How can Colleen spot and resolve a child who appears twice, especially when the initial workbook and the live form overlap? Which fields should parents be able to edit beyond name and date of birth?
- **606.** Who marks a Room as rented and links its current tenant? Lease records and date-based publication are outside this example for now. How should Matt bring in the room and tenant information already on the website?
- **Both.** The map leaves Excel workbook sync and the mechanism that triggers a 606 rebuild open.
