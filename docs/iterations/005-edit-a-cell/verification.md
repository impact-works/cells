# Iteration 005 · Edit a Cell · Verification

See the [design](design.md) and [plan](plan.md). A clean archive of `92348e3` passed `npm run verify` on Node 24.21 and Chromium 156. All 18 scenarios passed in memory, with SQLite, through MCP and in Chromium. The 76 unit checks and 31 focused browser checks passed. The build, typecheck, runner, landing page and audit passed. npm reported zero vulnerabilities and warned about deprecated prebuild-install and undeclared script approvals for esbuild and sqlite3.

After the change to allow edits across publication, the local suite ran on the code and tests committed in `c16c817`. All 18 scenarios passed on each of the four drivers, along with 76 unit tests and 32 browser checks. The runner, lint, typecheck, build and landing page checks passed. The scratch job stopped during the audit (exit 143). A separate audit on the same changes passed with zero vulnerabilities.

The browser used fictional data, SQLite and a loopback public repository fixture. The independent reader ran against that repository.

## Could typing in a private Table become public unexpectedly?

**Earlier experiment.** With Gallery in private Rooms, we delayed status responses in one tab, typed a draft there, published in another tab and clicked away in the original tab. The reader showed the edited text. Delaying the edit request itself until after approval also reproduced this result. The browser test at the time saw HTTP 200 when it expected 412.

At `92348e3`, with the privacy check inside the host’s write queue, the first experiment kept Gallery public and the text in the editor. The delayed request received 412. Explicitly choosing **Save Name** after seeing Public saved the edit. The application checks also covered an already accepted edit retried after publication.

**Revised 005 decision.** [Approval covers future Names](design.md#when-publication-and-editing-overlap). The revised [browser checks](../../../packages/acceptance/browser.test.ts) reproduced the earlier 412 and the draft held open on blur. After the change, the delayed save returned 200. With Public visible or status checks failing, clicking away saved once. In each case the independent YAML reader saw the new Name under the original ID. The two tabs used the same demo administrator. The [application checks](../../../packages/application/tests/application.test.ts) verified that an edit accepted before first approval still expired the preview and that retrying a private edit after publication preserved a later correction.

A separate Chromium replay held the toolbar at Private while another tab published Rooms. After a lost save reply, the editor offered **Retry save** even though YAML already showed Galerie du Nord. Retrying after a later correction preserved 北 Gallery in both the reopened grid and YAML. An obsolete conditional request returned HTTP 400 and an MCP tool error, leaving the Name unchanged.

## Can a retry undo a later correction?

Reopen Rooms after changing Metal studio to Metal workshop. The grid and YAML showed the correction under the same IDs with the other two Rooms unchanged. Hold the next edit’s reply after commit, make a different correction in another tab, drop the first reply and retry. Both the reloaded grid and YAML retained the later Unicode text. At 390 px, adding a fourth Room and cancelling the typing left one extra blank Room in YAML. The unsubmitted text stayed out.

The [shared scenarios](../../../features/publish-view.feature) include two corrections during a publication outage. That example passed on its first complete run. It stays because it checks that the independent reader catches up to the last edit under the original ID after an outage. The application retry test separately counts accepted events and checks conflicting reuse.

## Live Docker checks

The [Rooms CI run for `c16c817`](https://github.com/impact-works/cells/actions/runs/51904985281) passed both Group Host tests and the Playwright demo on Ubuntu 24.04 with [Group Host 0.15.0](../../../demo/compose.yaml).

- The [Group Host tests](../../../packages/acceptance/group-host-live.test.ts) updated a Room under its original URI. The host rejected a stale write and denied an update to the public schema. After a restart, an MCP edit changed Metal studio to Metal workshop under the same public ID.
- In the [Playwright demo](../../../packages/acceptance/demo-live.test.ts), the independent YAML reader saw the correction and then a fourth Room, Pottery studio. The original three IDs stayed the same.

The run used a fresh grant and one Cells host. [Demos created before 005](../../../README.md#publish-the-rooms-view-on-your-laptop) need a fresh grant to update public Rooms.
