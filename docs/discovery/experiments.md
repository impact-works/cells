# Discovery experiments

## E1 · Reconstruct recent handoffs

**H02 · What does it cost to keep someone else up to date?** Start with one maintainer and one recent update. Use the [invitation and interview guide](interview-guide.md). A smooth exchange is worth hearing about too.

Recruit six maintainers of spreadsheets or small apps. Include three who recently built with AI, three who didn’t and at least two who are happy with their setup. In three organisations, interview the person on the other end separately. Ask each to reconstruct the same incident from memory or with fictional details.

Find out who entered what, which messages followed, who waited and what happened after a correction. Ask who could drop a step, approve access or pay for a change (H08). Listen for workarounds when the usual process didn’t fit (H14).

**Try a paired task if** at least three owners can show a recurring cost and two return with a colleague and a specific workflow. Distinguish agreeing, booking and attending. If the second person gains nothing, look for another exchange. If too few owners can show a cost or bring someone back, reconsider whom to recruit.

### Recording evidence

Use one [observation](observations.csv) per side of each exchange per cycle, with an anonymous case ID. Distinguish reports, estimates and direct observations. Add each side’s active minutes once. Keep waiting separate. Leave unknowns blank and use zero only when observed. Keep contact details, consent records and original files outside the repo.

Record decisions, contrary evidence and what would change our minds in the [learning log](learning-log.md). Before each test, agree who decides and record any changes to the criteria. Track interest, changes in routine and payments separately. See the [hypotheses](hypotheses.csv) and [research behind the proposed sample](../research/2026-12-17-desk-research/discovery-memo.md).

## E0 · Compare introductions in parallel

**H15 · H03 · H02** · [Revised before launch on 19 December](learning-log.md). The [hosted preview](../../landing-page/README.md) collects no signups. E1 can start independently.

- **Compare** “One cell. A thousand remixes.” (reuse) with “Share the job, not the whole sheet” (delegation). Address community groups and public research teams in both arms. Vary only the headline and opening paragraph. Keep the demo, story order, calls to action, portability plans, storage calculator, form and follow-up identical.
- **Before launch** confirm public access, privacy and early-access copy. Set a worthwhile uplift based on outreach cost, estimate sample size from a baseline and agree when to stop. Randomise one new campaign at `/?test=switch&utm_source=handoff03` using the fresh v5 assignment key. Exclude direct visits and previews. Changing the source alone won’t reset assignment.
- **Measure** successful signups per distinct observed browser ID in each arm, counting each ID once. Report counts, percentage-point difference and uncertainty interval. Using the same denominator, report the share who built, update or took over a system others rely on and the share who offered a call. Keep “Just curious” distinct from no answer. Record calls arranged and held privately. For E1, follow up with people who offered a call and note their exposure and arm.
- **Check** balance and missing events with [cohort.sql](../../landing-page/scripts/cohort.sql) for one source and agreed UTC bounds. Exclude late answers and save a dated snapshot at close. Call offers and [clicks and signups per story viewer](../../landing-page/scripts/stories.sql) are descriptive. Story order is fixed.
- **Decide** which invitation to lead with. A clear delegation win favours E2 and a narrower social claim. A clear reuse win favours recruiting for E3. If the interval covers both negligible and worthwhile effects, report inconclusive. Neither signups nor call offers demonstrate a switch.

## Later tests

### E2 · Can people safely update their part? (H03, H05, H12)

Have four pairs correct a fictional rental before a deadline using their best current method and then the prototype. Alternate adding a rule during editing and defining it up front. Check predictions, later edits and receipts. Try to read another family’s record, change a restricted field and edit after the deadline. Check direct requests and downloads too. Paper tests show comprehension only.

Continue if three of four pairs complete the allowed task unaided and at least three reduce total work. **Any unintended read or write stops a live trial.**

### E3 · Is following corrections worth switching for? (H01, H13)

Offer four pairs their usual method, an approved copy or a continuing link. Match form, permissions and approvals. Alternate presentation order. Simulate a correction and check timing, privacy and the recipient’s own work. After a successful simulation, get permission for a low-risk real trial. Include setup, maintenance and any openly disclosed manual relay in the work measured.

Pursue connected data if at least two of four pairs voluntarily choose the link because it stays current, use a correction and keep a duplicate step retired for two consecutive real cycles with less combined work and no unauthorised access. Wait for real cycles. A missing correction stays unobserved. If delegation alone helps, simplify the offer. If approved copies win, explore versioned releases.

### E4 · Can someone else take over or build on the work? (H04, H06, H07, H16)

Compare matched rule changes with and without examples for four successors. Keep examples prominent only if unaided accuracy improves on allowed, exceptional and refused actions. Track confidence separately. Look for two of three builders to choose a shared source over an export and handle a change without copying the rule. Compare regressions and repair effort across AI and spreadsheet work. Check who defines committed versus paid amounts.

### E5 · Who pays and what could stop the purchase? (H08, H09, H10)

Trace a previous purchase or migration. Find the approver and any veto. Would a verified restore remove an actual objection? Agree scope, price and support limits with the founder before offering a pilot. Record refusals, acceptances, payments and renewals separately. Compare recruitment, setup and support costs by source. If only setup sells, examine a service model.

### E6 · Can other tools and hosts honour the rules? (H11, H12, H17)

Keep private data out until independent checks pass. Use fictional records on real infrastructure to test permissions across grid, form and MCP, authentication, stale writes, concurrent edits, revocation and recovery. Have another operator restore history and rules on a clean host, then test an upgrade and list connections needing repair. A local restore alone establishes no production guarantee. Separately, offer a public file or feed and watch how a builder handles a correction.
