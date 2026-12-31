# Iteration 009 · One Cells application implementation plan

> **For agentic workers:** Use subagent-driven-development or executing-plans. Track steps here.

**Goal** — Clara can sign in, edit any Table and share a working read-only link from an ordinary local installation.

**Architecture** — Extend the signed-in host. Bind a public destination and separate grant to each approved Default View. Rebuild pending work from private history and read the public grid anonymously.

**Tech Stack** — Node 24, TypeScript, SQLite, Group Host, PDS, PLC, Mailpit, React, Vite, Cucumber and Playwright.

**Spec** — [Approved design](design.md)

**Iteration** — The [009 stories](../../story-map.yaml) extend joining, private Tables and Publishing. Keep HTTP MCP for 010 and attribution for multiple administrators. The builder owns integration choices.

## Global Constraints

Use System operator, System invitation and Organization administrator. Default Views inherit Table names. Keep Name as the only Field. Authenticate private requests against live sessions and bind approvals to the exact preview. Use this.setup for Givens and this.driver for observations. Keep fixture identities in tests and development seeds. Start fresh without migration. Use the design’s exact wire examples.

## Review Focus

Cross-Account access and stale tabs, provider callbacks, two independent grants, public data leaks, identical names, lost replies, pending edits, restart and repeat seed. Preserve dated evidence.

---

### Task 1: Edit and share a Table through the signed-in adapters

**Acceptance** — [Private Tables](../../../features/private-table.feature), [Publishing](../../../features/publish-view.feature) and the signed-out reader example in the design. Clara can edit a Table from her signed-in Database, approve its Default View and copy a verified link. Signed-out Nina sees only Hills, Published by Wildflower, Names and public protocol information. Signed-in visitors see the same grid.

**Files** — packages/ui/src/{Join,Database,PublicationControl,main,PublicView}.tsx, client.ts, styles.css, packages/http/src/join.ts, packages/mcp/src/{index,invitations}.ts, corresponding adapter tests and packages/acceptance/organization-live.test.ts.

**Interfaces** — The host supplies AccountCells extended with optional publishView(command: PublishView): Promise<PublishViewResult | {authorize:string}> on the returned app and optional readPublic(path: string): Promise<PublicView> on the function object. PublicView exported by @cells/application is {name:string,publisher:string,uri:string,origin:string,collection:string,rows:{id:string,name:string}[]}. PublicationStatus gains optional url:string and blocked:boolean. POST /api/public-view with {path} is anonymous. Register read_public_view even when disconnected. Publish via existing /api/execute. Consent review returns the string describing the action. The callback returns an Organization id for creation or the full root-relative Table path for publication. Keep the existing test-only standalone grid and identity fixtures working. Development serves the same HTML including host-injected meta tags.

- [ ] Extend the signed-in journey one example at a time. Assert the Database allows creation and editing, stale tabs fail, link visibility follows verification and public pages have zero editable inputs. Check MCP uses the connected Account and can read a public View without one.
- [ ] Run focused adapter tests before each change. Expect missing tools, unavailable Table controls or an inaccessible link.
- [ ] Wire signed-in grid navigation, confirmation and provider consent, public route and anonymous reader, and reuse the Table tools through AccountCells. Keep the UI usable at narrow widths.
- [ ] Run npm run build, relevant node --import tsx --test checks and npm run test:browser:scenarios. Verify the service journey with Task 4. Commit the signed-in adapters.

### Task 2: Publish and read an independent Collection

**Acceptance** — The design’s two Default Views and empty View examples. Assert Hills and Bus stops have distinct Lexicons, anonymous metadata agrees with the approved publisher and Collection, and blank Names retain stable keys.

**Files** — packages/application/src/{index,publishing}.ts, packages/publishing/src/{public-repo,delivery,records}.ts, packages/publishing/tests/publishing.test.ts and affected fixtures.

**Interfaces** — A per-request PublishingConfig carries the path and destination. A delivery pass consumes that same binding and a scoped fetch. readPublicView(destination: PublicDestination) returns Promise<PublicView>.

- [ ] Run the publishing tests with assertions on social.cells.view and anonymous records. Expect missing metadata.
- [ ] Generalise disclosure, bind approved names and address to the event, verify schema and rows before creating metadata. Validate anonymous responses.
- [ ] Run node --import tsx --test packages/publishing/tests/*.test.ts and the publishing feature. Commit the protocol changes.

### Task 3: Obtain and recover per-View permission

**Acceptance** — An outdated confirmation requests review, a refused second View stays private, Hills updates independently. Restart delivers pending edits with no session. Duplicate display names get distinct routes.

**Files** — packages/host/src/{organizations,provision,signed-in-cells,publications}.ts, packages/storage/src/sqlite.ts and packages/host/tests/organizations.test.ts.

**Interfaces** — organizations(root, groups) supplies forAccount, readPublic and close. Store protected grant references and unique namespace allocations locally. Use Task 2 inside the Organization queue and expose Task 1’s AccountCells.

- [ ] Exercise real private commands with fake Group connections and assert approval count, suffixes, refusal, stale preview, retry and restart using node --import tsx --test packages/host/tests/organizations.test.ts. Expect Table access denied initially.
- [ ] Derive bindings server-side, check identity and scope, journal reservations, request proof only on first approval and resume delivery per View. Enforce current Account before writes.
- [ ] Run host tests and the two-grant check against Group Host. Commit protected publishing.

### Task 4: Start one installation with or without development data

**Acceptance** — Follow the design’s clean, seeded and restarted walkthroughs. Verify the operator can invite, Bryan has no access to Clara’s data, Nina has a pending invitation and repeat seed preserves edits and links.

**Files** — compose.yaml, development service files, scripts/seed.ts, packages/host/src/join.ts, package.json, scripts/verify.mjs, .github/workflows, packages/acceptance, README.md and development docs.

**Interfaces** — npm run dev and npm start serve the same host on 127.0.0.1:4175. npm run mcp adds stdio. npm run seed takes exclusive access to the same development store.

- [ ] Exercise the clean workflow and repeat seed checks. Expect missing commands and root Compose.
- [ ] Move supporting services to root Compose, consolidate startup and private storage, add explicit seed and reset, remove demo launchers and fixture paths, update terminology, CI and guidance.
- [ ] Run npm ci, lint, typecheck, unit, build, direct, file, MCP, browser and service checks. Inspect screenshots and public records. Commit setup and documentation.
- [ ] Review the branch, explore a failure case, record evidence in [verification](verification.md), update story cards, rerun CI and merge only when reviewed and green.
