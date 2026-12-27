# Iteration 001 · First private Table implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Clara creates Wildflower → Wildflower Ski Days → Kids → Sam, restarts Cells and finds exactly one Sam, while Matt cannot open Kids.

**Architecture:** Drive one TypeScript application from three interfaces. Use Emmett to append to one stream per Organization and derive both navigation and the default View from committed events. Use SQLite for the local demo and in-memory adapters for fast tests.

**Tech Stack:** Node 24, npm workspaces, TypeScript, tsx, Emmett, SQLite, Cucumber.js, MCP TypeScript SDK, React, Vite and Playwright.

**Spec:** [Iteration design](design.md) and [ADRs](../../adrs/README.md).

**Iteration:** The four [creation steps in 001](../../story-map.yaml) cover the Organization, Database, Table and record. Use all four [examples](design.md#behaviour) below in every driver. Matt owns later decisions on production storage and Space delivery.

## Global Constraints

- Use [Cells terms](../../lexicon.md). Account → Organization administrator → Database → Table → record. The single Primary field is Text called Name. The default View is the Table query. Names are labels and may repeat.
- Keep IDs stable and outside editable Fields. Allocate entity UUIDs once per intent. Persist the generated Primary field ID in TableCreated. Compare original creation inputs on retry.
- Bind the fake Account at the trusted host. Authorize every read and write including retries. Unknown and unauthorized targets give the same unavailable result without data or side effects.
- One local host at a time per file. Use fictional data only. Fake external services including Spaces and email. No live credentials or network integrations.
- Stop at a saved row. Leave sign-up, invitations, schema changes, editing, Links, import, sharing and publishing outside this demonstration.
- Run each example red then green through the interface being added. Keep Gherkin independent of transport. Use fresh state per scenario and retain only the store and fake identity across a restart.

## Review Focus

Task 1 proves discovery after reopen, authorization before replaying a result, concurrent versions and ambiguous commits. Task 2 proves real protocol calls and no actor override. Task 3 proves the browser never shows stale private values, retries preserve the draft, and the same history opens via MCP.

---

## File structure and shared contracts

Create a private root workspace for `packages/*` only. Keep the landing page independent. Paths below are relative to the repository root. Put the pure model and ports in `packages/application`, storage and trusted hosts in `packages/local` and React components in `packages/ui`. Keep executable examples and interface drivers in `tests`.

Use `Cells.execute(command: Command): Promise<{id: string}>` and `Cells.query(query: Query): Promise<ReadModel>`. Each command has a type and the new entity ID. CreateOrganization takes a name, CreateDatabase adds the Organization ID, CreateTable adds the Database ID too, and AddRecord takes the full parent path and Name value. ListOrganizations, ListDatabases, ListTables and OpenTable take the corresponding path. Lists carry IDs and names. OpenTable includes Field definitions and records keyed by Field ID. Use discriminated types. Accept only validated commands and queries at transport boundaries.

### Task 1: Find a private roster after restarting the application

**Acceptance:** Run “Someone creates their first Organization and Database”, “Someone creates the first Table in a Database”, “Someone opens a Table again after creating its first record” and “Someone tries to open a private Table from an unrelated Account” from the spec directly. Start with no Organizations. Prove discovery through each parent, an empty Table with one Field, durable data and denial for Matt.

**Files:**
- Create `package.json`, `package-lock.json`, `tsconfig.json`, `.gitignore`, `cucumber.mjs` and `package.json` in each of `packages/application` and `packages/local`.
- Create `packages/application/src/{index,organization,queries,store}.ts` and `packages/local/src/{index,sqlite,memory}.ts`.
- Test in `tests/{store,application}.test.ts`, `tests/features/private-table.feature` and `tests/support/{world,steps,direct,child}.ts`. Replace the spec’s Gherkin block with a relative link to the executable source when moved.

**Interfaces:** Produce the shared contracts above, `openCells(options: {accountId: string, file?: string}): Promise<Cells & {close(): Promise<void>}>` in local, plus a driver contract for the shared steps in world.ts. Bind a new actor only from the test harness.

- [ ] **Step 1.** Start with the adapter test `reopens and discovers the creator's Organization`. Then drive each scenario and the fault cases with these assertions.

```ts
assert.deepEqual(organizations, [{id: wildflowerId, name: "Wildflower"}])
assert.deepEqual(databases, [{id: skiDaysId, name: "Wildflower Ski Days"}])
assert.deepEqual(fields, [{id: fieldId, name: "Name", type: "Text"}])
assert.deepEqual(empty.records, [])
assert.deepEqual(reopened, saved)
assert.deepEqual(reopened.records.map(r => r.values[fieldId]), ["Sam"])
assert.deepEqual(mattOrganizations, [])
assert.deepEqual(denied, missing)
assert.equal(versionAfterDenial, versionBeforeDenial)
```

- [ ] **Step 2.** Run `npm run unit` and `npm test` as tests are introduced. Observe missing committed history or incorrect results with a working harness.
- [ ] **Step 3.** Verify write, close, reopen and Account discovery with matching Emmett and SQLite packages (start with 0.42.5). Implement the storage port in store.ts and both adapters. Use an inline transactional index or derive Organization IDs from stored streams. Exercise the same observable contract on both.
- [ ] **Step 4.** Implement `openCells` and the shared commands and queries in the two index files. Decide and evolve OrganizationCreated, DatabaseCreated, TableCreated and RecordAdded in organization.ts. Project from committed events in queries.ts. Validate ancestry, reject conflicting ID reuse, re-evaluate on version conflicts and read back the original ID after uncertain writes.
- [ ] **Step 5.** Run `npm run unit`, `npm test`, `npm run test:direct:file` and `npm run typecheck`. Check distinct IDs with equal labels, repeat and conflicting commands, incorrect parent paths, denied direct access and writes, definite failure leaving history unchanged, commit with lost reply yielding one row and stale version preserving both valid changes. Verify all four scenarios in memory and via an isolated file with a new child process on return. Compare all IDs and values and verify replay has no external effects.
- [ ] **Step 6.** Commit with `git add .gitignore package*.json tsconfig.json cucumber.mjs packages/application packages/local tests docs/iterations/001-first-private-table/design.md && git commit -m "Keep a private Table across restarts with Emmett"`.

### Task 2: Create and reopen the same roster from an MCP client

**Acceptance:** Repeat the four spec scenarios through a real MCP client, including Matt opening Clara’s known Kids ID. A new server process must list Wildflower and lead Clara back to exactly one Sam.

**Files:**
- Modify `package.json`, `package-lock.json`, `packages/local/package.json`, `cucumber.mjs` and `tests/support/world.ts`.
- Create `packages/local/src/{mcp,stdio}.ts`, `tests/support/mcp.ts` and `tests/mcp.test.ts`.

**Interfaces:** Consume `openCells` and the shared driver. Produce `createMcpServer(cells: Cells): McpServer` and `npm run mcp` over stdio. Expose all four commands and four queries as typed tools. Keep diagnostics on stderr.

- [ ] **Step 1.** Test `MCP uses the host Account`, tool discovery and the shared examples.

```ts
assert.deepEqual(toolNames.sort(), expectedNames.sort())
assert.equal(actorOverride.isError, true)
assert.deepEqual(denied, missing)
assert.deepEqual(afterRestart.records, beforeRestart.records)
```

- [ ] **Step 2.** Run `npm run test:mcp` and observe the first expected tool missing or returning an incorrect result.
- [ ] **Step 3.** Implement `createMcpServer` in mcp.ts and bind the host in stdio.ts. Translate validated inputs and safe errors. Keep one client per scenario session, close it and the server before reopening the file.
- [ ] **Step 4.** Exercise the same feature in `npm run test:mcp`. Expect four passes, IDs preserved, no private values in errors and no changes on denial.
- [ ] **Step 5.** Run Task 1’s checks plus the MCP protocol tests via `npm run unit`. Expect all green.
- [ ] **Step 6.** Commit with `git add package*.json packages/local cucumber.mjs tests && git commit -m "Drive the private Table through MCP"`.

### Task 3: Enter Sam in an Airtable-style grid and reopen it across interfaces

**Acceptance:** Run all four scenarios through Playwright. Navigate from an empty home to Kids, create Sam once, restart with a new browser context, navigate back and open the same deep link as Matt. Separately save through React and read through a fresh MCP process.

**Files:**
- Create `packages/ui/{package.json,index.html,src/main.tsx,src/Home.tsx,src/Database.tsx,src/Grid.tsx,src/CreateDialog.tsx,src/styles.css,src/client.ts}` and `packages/local/src/http.ts`.
- Modify `package.json`, `package-lock.json`, `tsconfig.json`, `cucumber.mjs`, `tests/support/world.ts` and `README.md`.
- Test in `tests/support/browser.ts` and `tests/browser.test.ts`.

**Interfaces:** Use `openCells`, the driver contract and Task 2’s MCP client. Produce `npm run build`, `npm start` and `npm run test:browser`. Serve the built UI and local JSON API on loopback. Keep storage outside served paths. Use the same file default as MCP.

- [ ] **Step 1.** Test `draft saves once and retains its identity on retry`, `private link unavailable` and `browser to MCP restart` alongside the shared examples.

```ts
assert.equal(await nameCells.count(), 1)
assert.equal(await nameCells.first().innerText(), "Sam")
assert.equal(retry.id, original.id)
assert.equal(await draft.inputValue(), "Sam")
assert.equal(await page.getByText("Table unavailable").count(), 1)
assert.deepEqual(mcpTable, savedTable)
```

- [ ] **Step 2.** Run `npm run test:browser`. Observe the missing creation control or unavailable grid on a loaded page.
- [ ] **Step 3.** Bind `Cells.execute` and `Cells.query` in http.ts and client.ts. Validate requests, prevent cross-origin writes and actor injection. Navigate by ID, refetch on return, clear old data on navigation and handle denied deep links without names or values.
- [ ] **Step 4.** Build the [Airtable grid](https://support.airtable.com/docs/airtable-grid-view) look with Cells branding. Use an Organization rail, coloured Database tiles, one-field creation dialogs, tinted Table tab strip, compact Grid view bar and a full-height pale canvas. Use 32px white rows, thin rules, numbered gutter, Text icon, Name header, blue active outline, plus row and count footer. Omit unavailable actions. Check desktop and narrow screens visually.
- [ ] **Step 5.** In Grid.tsx open a focused draft on plus. Escape cancels. Enter or blur on a filled draft submits once. Keep pending text visible, preserve it on failure and retry with the same ID. Count only saved rows. Verify keyboard focus, pending, failure, retry, cancel and double submission in `npm run test:browser`. Expect four scenario passes plus the browser tests. Document local setup and limitations.
- [ ] **Step 6.** Run the final checks below. Commit with `git add README.md package*.json packages/ui packages/local tsconfig.json cucumber.mjs tests && git commit -m "Create and reopen a private Table in the React grid"`.

## Final demonstration

Run `npm run typecheck && npm run unit && npm test && npm run test:direct:file && npm run test:mcp && npm run build && npm run test:browser`. Expect every run green. Replay the fictional journey in the browser. Check the saved IDs and one Sam after a process restart via MCP and the unavailable result for Matt. Inspect screenshots of home, empty and populated grid and retry. This demonstrates local history and application access checks only.
