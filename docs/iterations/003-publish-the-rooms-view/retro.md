# Retro · 003 · Publish the Rooms View

**Scope and goals** · Group Host research and delivery of [003](design.md), from the [plan](plan.md) at `645fe2d` to `f6e2e1d` on 23 December 2026 (00:35–02:00 Vancouver time for those commits). In the fictional 606 example, Matt approves Rooms once, Tenants stay private and a separate reader can regenerate YAML while Cells is stopped. We want straightforward code, quick feedback, meaningful checks and clear control over what becomes public.

**Participants** · The delivery lead facilitated and contributed observations. The 17 respondents comprised the [Group Host researcher](#objective) (@thread:thr_rvupwkmnuy), the design reviewer, the implementer, reviewer and follow-up reviewer for each of the four tasks, and the whole-branch reviewer, final fixer and final reviewer. The earlier Sharing research thread (@thread:thr_w9ix4mx5n3) was archived and could not receive messages. Its report is background only. No nested contributors were identified.

## Objective

All 17 responded. The Group Host research identified that authorisation must survive a restart. Its multi-administrator findings came from reading upstream code, outside this single-administrator check. Reviewing the design raised who must confirm in MCP. The [approved design](design.md) requires the client to show Matt the summary and obtain an explicit answer.

- The first direct run stopped at missing previews in nine examples and incorrect step argument counts in two. The first MCP and browser runs each skipped 72 of 127 steps after setup failures. Our [plan](plan.md#verification-and-evidence-gap) records the gap. All 127 eventually passed on each driver.
- Reviewers varied the fixture path (`405f39a`), removed the Organization configuration on restart (`7aa9ec2`) and changed the case of a UUID (`2286445`). These exposed a loader failure, a route to claiming an existing Organization and a stuck Publication. The loader probe showed a risk, with no observed public listener.
- After 22 passing browser tests, the `e3cb768` walkthrough logged a missing Retry after two Escape presses, then recovered and exited successfully. Focused checks reproduced the missing dialog and verified the fix in `56002d6`. A separate two-tab regression caught an obsolete confirmation loop in `9393fed`.
- At `f6e2e1d`, the [interruption check](https://github.com/impact-works/cells/blob/f6e2e1d0032c3fedb09feac4d00585e78b42c98d/tests/publishing.test.ts#L211) passed on first run. It stopped delivery after all public creates and before private confirmation, then proved one completion and zero extra creates on restart. Earlier tests stopped at different points.

The facilitator checked the clean run and screenshots for `f6e2e1d`. See the [verification record](plan.md#verification-and-evidence-gap). With Cells stopped, the independent reader returned three Rooms, then four with the original IDs intact. The test suite and separate walkthrough used fictional data.

## Reflective

All 17 responded. The design reviewer was surprised by how easily an assistant could appear to satisfy “explicit confirmation” without ever asking Matt. The researcher had a similar reaction when the client library could undo something the server supported. The host and storage teams described relief at seeing the loader probe work without opening a socket and the original administrator keep access after the fix.

The strongest recurring surprise was how little had to change for passing checks to miss something important. A capital letter stalled delivery. The grid could show Public behind an obsolete dialog, and [a draft written while private](https://github.com/impact-works/cells/blob/f6e2e1d0032c3fedb09feac4d00585e78b42c98d/tests/browser.test.ts#L806) could save on blur after another tab published. The interface reviewer singled out the successful probe that had logged missing Retry. The final reviewers valued two distinct observations of the stale review and were surprised that recovery already worked at the previously untested interruption point.

## Interpretive

All 17 responded, including the Group Host researcher in a follow-up. The [live restart check](https://github.com/impact-works/cells/blob/f6e2e1d0032c3fedb09feac4d00585e78b42c98d/tests/group-host-live.test.ts#L181) showed that Cells could reuse one administrator’s authorisation. A second approval for the same Organization would exercise a different path in the [TypeScript OAuth client](https://github.com/bluesky-social/atproto/blob/348394af9110f42261299c8d15267286eaa716ee/packages/oauth/oauth-client/src/oauth-client.ts#L444-L465), which by default revokes the previous session. We still need to test whether Cells can retain both approvals and resume publishing after one administrator leaves without asking the other to reconnect.

The shared scenarios made it cheap to compare interfaces, but all four drivers can repeat one assumption. For instance, both local backends saw the same lowercase Organization ID. Holding history constant and varying just one thing made the cause easier to isolate. The first direct run never reached the later assertions, so its failures tell us little about whether those assertions would catch a regression.

Matt’s question about duplication gives us a way to judge a test that passes immediately. **What plausible mistake would this test catch that an existing one would let through?** The [model check](https://github.com/impact-works/cells/blob/f6e2e1d0032c3fedb09feac4d00585e78b42c98d/tests/publishing.test.ts#L67) could pass while the [obsolete dialog](https://github.com/impact-works/cells/blob/f6e2e1d0032c3fedb09feac4d00585e78b42c98d/tests/browser.test.ts#L728) stayed open. The interruption check covered a gap between successful writes and confirmation, even though the implementation already recovered correctly. A probe that reloads can establish that a journey eventually finishes while concealing that Matt lost his place.

The [previous retro](../001-first-private-table/retro.md#human-priorities) prioritised repeatable runs and earlier screenshots. Both helped here. We could revisit logs by revision and spot wrapping at 390 px. A still image could not tell us what two Escape presses did during a delayed response. We did not measure time saved.

**Limits** · The interruption test restarted a consumer over retained memory. The live tests restarted Cells with the Group Host still running. Neither killed a live process at that exact interruption point. Losing a host binding was tested with SQLite. A change of visibility between the last browser poll and a save remains possible. We relied on a cooperating MCP client and a single writer.

## Decisions

All 17 proposed changes. The shortlist combines related proposals. Keep using saved logs, narrow screenshots and the independent reader. The path with spaces and the delayed Escape check already exist in 003. They illustrate the techniques below. Reviewers also suggested temporarily reintroducing a defect to test an assertion. Matt’s caveat puts the duplication check first, with a temporary change only if doubt remains. The research suggestion to test two grants through the real client belongs with the later administrator handover story.

### A1 · Check for duplication when a test passes immediately

A passing restart test looked redundant until we saw that earlier checks missed the gap between public writes and private confirmation.
Ask which mistake the nearest existing test would miss, then keep the new test for that risk, improve the existing test or drop the duplicate.

### A2 · Work through one behaviour at a time

Eleven examples failed before the later rules ran, leaving us unsure whether those assertions would detect the intended mistakes.
Implement one behaviour at a time and link the first relevant assertion in the log so a reviewer can distinguish an expected failure, an immediate pass and a step that never ran.

### A3 · Combine two actions during review

The stale preview and successful publication passed separately, yet together they could trap Matt in a confirmation loop.
Try two actions that affect the same state while a draft or dialog is open and check that the user can finish without reloading, approving twice or accidentally saving.

### A4 · Vary one assumption in an existing test

The same configuration across test runs concealed both a delivery failure and a way to claim an existing Organization.
Change one realistic input, such as ID casing or the host configuration on restart, and retain the variation if it exposes a failure the standard setup misses.

## Human priorities

**A1 and A2 agreed.** Matt chose both for the next iteration. The [BDD automation guidance](../../../.agents/skills/bdd-automation/SKILL.md#drive-one-example-at-a-time) already covers both. At the next retro we can look at one example that passed immediately and ask which distinct mistake justified keeping it, or why we dropped it. We can also check whether the logs show which assertions ran and which an earlier failure prevented us from reaching.

**A3 · Try [exploratory testing](../../../.agents/skills/writing-plans/iteration-delivery.md#exploratory-testing) at the end of the next behaviour iteration.** The two-tab bug is a good reason to give a tester a question and let them choose how to investigate it. For example, “Can I accidentally publish a Room I started entering while the View was private?” At the next retro, compare any surprises with what the scripted examples covered.

**A4 · Matt spotted a connection to mutation testing.** Varying an input or the setup, such as trying an uppercase Organization ID, is one technique available during exploration. The reviewers’ suggestion to temporarily reintroduce a defect is manual mutation testing. For example, remove ID normalisation in a disposable copy and run the unchanged tests to see whether they catch it. Automated mutation testing remains a future experiment.
