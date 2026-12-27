# Iteration 005 · Edit a Cell implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Correct a Name in place and see the corrected Room under the same public ID in YAML.

**Architecture:** The Database decides edits to a Cell. React and MCP share that decision. The existing Emmett consumer delivers the latest public revision and verifies it anonymously.

**Tech Stack:** Node 24, TypeScript, Emmett, React, Cucumber, Playwright, local AT Protocol Group Host.

**Spec:** [Iteration design](design.md)

**Iteration:** Edit a record by hand, keep the published Rooms View current and read it independently. Move the agreed examples from the design into the corresponding tests and link them back. Defer additional Fields, deletion, undo, collaboration features and website changes. The builder checks the existing demo grant.

## Global Constraints

- Use `EditCell` with `id` (the edit UUID), `organizationId`, `databaseId`, `tableId`, `recordId`, `fieldId` and `value` (string). Reject unknown arguments, including obsolete conditions. Return `{ id }`. A new intentional edit has a new ID. Retries keep the same ID and text.
- Record `CellEdited` in the private Database stream with the initiating Account, edit ID, Table, record, Field and value. Keep prior histories readable. Only the Name Cell accepts edits. Only record Names may be blank.
- Use `editCell(path: TablePath, recordId: string, fieldId: string, value: string): Promise<void>` in the shared drivers. Keep public IDs independent of Names. Continue to use `RecordPublication` after verification.
- Drive each example separately. Keep focused failure and passing evidence, drop redundant first-pass tests and adapt obsolete expectations. Use fictional data, managed scratch on PA and no new dependencies.

## Review Focus

Watch for edits leaking through invalid paths, lost replies overwriting newer values, stale summaries, doubled commits on blur, status checks blocking authorised edits, and an old public delivery replacing a newer Name.

### Task 1: Correct one of two private Names through the application and MCP

**Files:** `packages/application/src/{schema,index,database,queries,publishing}.ts`, `packages/local/src/mcp.ts`, `tests/{application,mcp}.test.ts`, `tests/support/{requests,mcp}.ts`.

- [x] Drive the two Sams example through the application. Run `node --import tsx --test --test-name-pattern='[Ee]dit' tests/application.test.ts`. Observe the missing edit and then replay the original row IDs, order and corrected second Name.
- [x] Check access and ancestry before matching retries. Drive the lost reply example including a later edit, an exact retry, conflicting reuse, and the original AddRecord replay. Verify only two edit events. Check blank record creation, empty text and unchanged validation on other names.
- [x] Include edits in the affected Table revision. Verify the old approval expires after a correction without a count change. Mention blank Names and future edits in the summary.
- [x] Register `edit_cell`, expose the driver operation on direct and MCP requests and verify the actual tool schema, command and result. Run `node --import tsx --test tests/application.test.ts tests/mcp.test.ts` and commit the scoped changes.

### Task 2: Edit a Name from the grid

**Files:** `packages/ui/src/{Database.tsx,Grid.tsx,styles.css,client.ts,PublicationControl.tsx}` as needed, `tests/browser.test.ts`, `tests/support/{browser,world,steps}.ts`, `tests/features/private-table.feature`.

- [x] Drive the shared two Sams example, using the real grid for the browser driver. Run `npm test -- --name 'two children'`, then the same example on SQLite, MCP and browser after a build. Verify identity across reopening and privacy.
- [x] Drive + then Escape leaving one saved blank row. Use AddRecord once, then the same editor as existing rows. Update old draft and read-only checks. Verify double click, replacement typing, Enter moving down, Tab, click away, Escape, Delete and no unchanged submission.
- [x] Check delayed or lost replies, blur, focus, composition, status changes, failed refresh and denial. Verify a failed edit retains text and retry identity. Run `npm run build` and `npm run test:browser:unit`, capture focused grid evidence and commit.

### Publication during an edit

Follow [the agreed ordering examples](design.md#when-publication-and-editing-overlap). Defer in-app notifications. Keep the publication indicator and report failed status checks independently.

- [x] In the [browser checks](../../../packages/acceptance/browser.test.ts), publish from another tab during a draft and while a save is in transit. Verify a single edit on blur and the new public Name under the original ID through the independent reader. Repeat with status unavailable.
- [x] In the [application checks](../../../packages/application/tests/application.test.ts), verify access and target checks after publication, an exact retry across publication and an expired preview in the reverse order. Verify the [MCP tool schema](../../../packages/mcp/tests/tools.test.ts) accepts only the ordinary edit arguments.
- [x] Remove the edit condition, its error handling and the editor’s dependency on status checks. Keep failed edits available for retry.

### Task 3: Deliver corrections to the same public Room

**Files:** `packages/local/src/{delivery,public-repo,group-host}.ts`, `demo/provision.mjs`, `scripts/rooms-yaml.mjs` if needed, `tests/support/{public-repo,publishing}.ts`, `tests/features/publish-rooms.feature`, `tests/{publishing,group-host-live,demo-live}.test.ts`.

- [x] Drive clearing Gallery and correcting Metal studio twice during an outage, one scenario at a time with `npm test -- --name 'Clearing a Name'` and `npm test -- --name 'two corrections'`. Compare original public IDs, blank YAML, pending status and verified recovery.
- [x] Consume CellEdited for the bound Table. Allow conditional updates of known earlier public Room values, refuse unexpected content and guard concurrent changes. Test a dropped write reply, stale writes and unrelated content through `node --import tsx --test tests/publishing.test.ts`. Reuse the existing anonymous readback.
- [x] Scope update permission to Rooms. Extend the live demo to compare YAML before and after Metal studio becomes Metal workshop. Verify the same ID and unchanged neighbours, waiting for the independent reader.
- [x] Run `npm run test:group-host` and `npm run test:demo` with Docker. Record [results and limitations](verification.md#live-docker-checks).

## Delivery

- [x] Document the [changes to the domain model](design.md#changes-to-the-domain-model) and update demo instructions, affected visual guidance and scenario links. Keep one source per example.
- [x] Run `npm run verify` on a clean copy. Expect all four drivers and regression checks to pass. Inspect the rendered grid and independently replay the first working example, including a change during an outstanding save. Record [verification results and remaining gaps](verification.md).
- [x] Review the whole branch, reproduce material findings, recheck fixes and record results before handing over.
