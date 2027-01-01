# 009 · One Cells application

See the [design](design.md), [implementation plan](plan.md), [pull request and final checks](https://github.com/impact-works/cells/pull/1/checks) and [local walkthrough](../../development/running.md).

## Automated evidence

The [first Ubuntu run](https://github.com/impact-works/cells/actions/runs/52922846975) passed on PR head `c69dfae` with Node 24. The workflow started the root Compose project, ran a clean install, lint, type checks, unit tests, build, live services, shared scenarios and browser tests. It stopped and recreated the services with the same volumes during the signed-in journey.

Local Linux checks used Node 24.21.0 and Chromium 156 via `CELLS_CHROMIUM_EXECUTABLE`. Docker was unavailable locally. The real service tests here used the Group Host 0.15.0 executable from the pinned image, the local PDS and PLC directory, and Mailpit 1.26.2. Unrelated 008 notes and skill edits were present in the checkout and excluded from the branch.

- `npm ci`, `npm run build`, `npm run verify -- scenarios` and `npm run verify -- browser` passed. All 32 shared scenarios passed in each of memory, SQLite, stdio MCP and Chromium. All 35 browser tests passed. These runs started at `c69dfae`. The independent reader and documentation changed during the browser run.
- At `73f4ce1`, the working files for lint, type checks, 112 unit tests and all four live service tests passed. The runner, landing and audit checks also passed. The [extended live journey](../../../packages/acceptance/organization-live.test.ts) at `52cf566` passed with two same-named publishers.
- The empty installation had no System invitations. Matt issued the first invitations over stdio. Clara joined by email, created an Organization, Database and Tables, published Hills and an empty Bus stops, and corrected Pine Ridge. Signed-in and signed-out public pages had no editing controls. The original Database URL and Table bookmark worked again for Clara after restart. A separate reader reconstructed the private IDs and creator. Anonymous reads of events, profile and membership returned 401.
- Bryan joined with an existing identity. He could neither open Clara’s private links nor add a record through MCP. Stale tabs lost their private data. Bryan’s own Organization and Hills with the same names produced a suffixed link. Both links retained the correct rows.
- [Two independent approvals](../../../packages/acceptance/publication-live.test.ts) produced distinct Collections. Editing Hills retained its row key and left Bus stops unchanged. A second Hills had its own empty Collection. Host tests covered refused permission, stale previews, a stalled public write and recovery after restart without a session.
- [Repeat seed](../../../packages/acceptance/seed-live.test.ts) preserved the original View URI, the corrected Name and Birch Hill. Private Kids and Bus stops had five and four records. A concurrent seed was refused.

## Exploratory checks and review

In a disposable installation I ran `npm run dev` and later `npm start` with the built UI. At 390 pixels wide the public page showed Hills, Published by Wildflower and the three seeded Names. The private Kids path and guessed links under /api and /apiary all showed View unavailable. Clara could sign in and reach the editable Hills grid. Stopping Group Host while Cells was still running made the public page unavailable without leaking any private values. The [YAML example](../../../examples/view-yaml.mjs) read all three Names directly from the public View URI. The adapter review also covered narrow public and confirmation screens and desktop blocked delivery.

The first review exposed ambiguous publisher disclosure, an overly broad Vite proxy, and a queue that could delay private edits while public writes waited. The revised preview labels the private Database, the proxy allows public URLs and the delivery worker releases the private queue before writing. Focused re-review confirmed that signing out discards unused authority and that stale consent returns to review. Publication consent requests only the approval operation. Giving Nina a separate invitation address let her create a new email identity despite her existing local handle. I accepted that invitation and signed back in by email.

## Whole-branch review

Two cases needed fixes. Case-insensitive filesystems could conflate grants for **Bus stops** and **Busstops**. Grant filenames now use the lowercase digest of the full Collection. In the development browser on Linux I published both, added Library annex to the first and checked that the other stayed empty. This checks independent delivery. A regression test compares the case-folded filenames.

A failed approval could leave an unused reservation. The host now checks the private stream under the Organization queue. A confirmed empty stream allows disposal. If the response was lost after a commit, the decision remains valid and delivery resumes. Tests distinguish these outcomes and an unavailable read during recovery. The live service suite passed again with the updated grant storage. At `966cd68` the fix checks passed lint, type checking, all 117 unit tests and the 32 direct scenarios. The [pull request checks](https://github.com/impact-works/cells/pull/1/checks) track the complete revision including this record.

## Mac walkthrough and limits

Matt tried 009 on his Mac. He liked the readable public link and the collapsed AT Protocol details. He noticed a flicker when switching Tables and had trouble finding his way back to the dashboard from a Database.

The full restart and grant checks remain open on Mac. Follow [Run Cells locally](../../development/running.md) on a fresh installation. Copy the Hills link and bookmark the private Database as Clara. Edit a Name, stop Cells, restart Compose with its volumes intact, seed again and open both links. Check the private bookmark as Bryan and the public link signed out. Check that publishing **Bus stops** and **Busstops** keeps their grants and updates separate.

External provider consent, real mail, public DNS and hosted deployment remain unverified. The local services use fictional credentials. HTTP MCP and delegated command authorization remain in 010.
