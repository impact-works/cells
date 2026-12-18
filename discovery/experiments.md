# Does a continuing connection earn the switch?

**The decision is whether to make social data the reason to switch.** A team could get all it needs from a better form. Give it that option, then see whether it will change the way it works to keep a second tool connected.

All numbers below are **proposed rules for deciding what to learn next**. The [original memo](../research/discovery-memo.md) proposed the interview, delegation, handover and second-builder counts. The tighter copy-versus-link comparison and two-cycle rule are new proposals. None is a result or a market-wide estimate. Agree who decides, which workflow counts and when to stop before running a test.

## Start with one change

A furniture supplier moves an arrival from 9 June to 11 June. The workshop updates its plan. The customer must still see the previously approved pickup date. The planner approves a new date. Then the supplier corrects the arrival again. Who has to type it, who needs to know, and what can safely stay still?

Keep the existing process as a third choice. Use an equally easy form, the same permissions and the same approval step in both test versions. In one, the recipient gets an approved copy. In the other, they can connect their own tool to later approved corrections. Alternate which version people see first. Use made-up orders, costs and people. The landing page illustrates this. Running the experiment needs a facilitated exercise or a small working connection.

## E1 · Reconstruct recent handoffs

**H02 · H14 · H08** · Proposed first week

Interview six maintainers, including three recent AI builders, three others and at least two happy with their current approach. Speak separately with a counterpart in three organisations. Ask them to walk you through the last change before showing the idea. Use the [interview guide](interview-guide.md). Record both sides’ time, waits, corrections and messages. Ask who was able to retire the old step, approve access and release money.

Proceed if at least three owners can show a recurring cost and two return with a colleague and a specific workflow. Record the difference between agreeing, scheduling and attending. If the second person gains nothing, find a different exchange. Recruit additional pairs for the next task if needed.

## E2 · Test safe delegation

**H03 · H05 · H12** · Proposed second week, subject to recruitment

With four pairs, start by measuring their best current method. Then let a fictional Wildflower parent correct one rental before a deadline. The coordinator owns ticket orders. The ski hill receives totals. Check a permitted edit, a different family, a forbidden field, a late change and the receipt. Include direct requests and downloaded data when using a working prototype.

Alternate whether a builder starts with a blank grid and adds a rule on sharing or must define it before entering anything. Observe where they need help. Record completion, prediction and ability to change the restriction later. A small task can expose confusion. It cannot establish that one design is generally superior.

Continue if three of four pairs can complete the allowed task unaided and total work falls for at least three pairs. **Any unintended read or write stops a live trial.** A paper exercise can only test comprehension. The bundled room register has no access enforcement.

## E3 · Observe the second correction

**H01 · H13** · The decisive value test

1. Ask four eligible pairs to choose their usual method, an approved copy or an ongoing link for the same task. Include setup and maintenance time when they actually use it. Note whether they need help.
2. Introduce the second correction. Check that internal planning updates, the unapproved value stays private, the recipient sees the right version after approval and local work stays intact. Ask when they would freeze a copy.
3. If the simulated task works, ask to try it on an appropriate low-risk workflow at the next real opportunity. Obtain the organisation’s permission first. A human can relay an update transparently during discovery. Count that labour and avoid implying an automated connection exists.
4. Observe two consecutive real cycles. Record the old step, who stopped doing it, who picked up any new work and whether anyone recreated the duplicate. A commitment or simulation alone never counts as a switch.

**Proposed decision.** Pursue the connected-data promise if at least two of four pairs voluntarily choose the link, use the correction and keep a duplicate step retired through both cycles with less combined work and no unauthorised access. Check that staying connected drove the choice. If only delegation works, narrow the next offer to the safer update. If copies win for approval or audit reasons, explore versioned releases. If the second correction never happens, report the case as unobserved. Do not count it as a failure or success. Wait for the actual cycle even if that takes longer than two weeks.

## E0 · Run the message comparison in parallel

**H15** · Ready for review. The hosted page remains private.

| Part | Plan |
|---|---|
| Treatment | “A spreadsheet with a life of its own.” The paragraph stresses reuse in other people’s tools. |
| Comparison | “A spreadsheet that works your way.” The paragraph stresses adaptable workspaces. |
| What's held constant | The illustrations, examples, ownership promise, call to action and form. Both groups see social examples further down. Only the introduction is compared. |
| Population | One new campaign with one source and random assignment through `/?test=switch&utm_source=handoff01`. Direct visits and preview links are excluded. Confirm public access and the privacy and early-access copy before any external launch. |
| Primary measure | Distinct assigned browser IDs with a successful signup divided by distinct observed IDs in that arm. Report both counts and the absolute difference in percentage points with an uncertainty interval. |
| Secondary measure | Distinct IDs choosing a tool, including “Another tool”, divided by observed IDs. Keep “Just curious” separate from an unanswered question. Neither a tool name nor a signup establishes switching. |
| Analysis | Use [cohort.sql](../landing-page/scripts/cohort.sql) with one source and agreed UTC bounds. Check group balance and missing events. Take a dated snapshot at close. Avoid mixing prior visitors. A new source label alone does not reset a browser's stored assignment. |
| Decision | Before launch set a worthwhile uplift based on outreach cost, estimate a sample size from a baseline and set the end rule. Those inputs are unknown today. If uncertainty spans both negligible and worthwhile effects, report inconclusive. If social clearly wins, use that introduction to recruit for E3. |

Read the [site guide](../landing-page/README.md) for sticky assignment, the difference between email and browser counts, and how to review both versions offline. The signup asks about early access. Seek appropriate permission for separate research follow-up. No visitor data accompanies this pack.

## E4 · Hand the system to a second person

**H04 · H06 · H07 · H16**

- Give four successors matched cutoff changes, alternating description-only and description-plus-examples. Test an allowed action, an exception and a refusal. Keep examples prominent only if correct unaided answers improve. Record confidence separately.
- Offer three independent builders a file and a shared interface. Change the original rule later. Continue investigating reuse if two voluntarily keep a shared source and handle the change without copying its rule. Record regressions, time spent on integrations and repair work. Compare AI-assisted and spreadsheet work descriptively.
- Use a fictional $10,000 budget, a $2,000 commitment and $500 paid against it. Ask why $8,000 remains available to commit while $9,500 of the original cash budget is unspent. Make another $500 payment. Correct answers are $8,000 and $9,000. Who owns each definition? A difference between valid measures is not itself an error.

## E5 · Find the buyer and the exit condition

**H08 · H09 · H10**

Ask for the last purchase or migration, who vetoed alternatives and what had to be rebuilt. Find out whether an independently verified restore would remove a real objection. Ask for a dated review with the person who can approve the next cycle. For a priced experiment, agree scope, price and support limits with the founder before making any offer. Record acceptances, refusals, an actual payment and a renewal separately. Count time spent recruiting, setting up and supporting each account. If only setup wins payment, examine the economics of a service. Avoid treating enthusiasm for open source as buying evidence.

## E6 · Test technical promises independently

**H11 · H12 · H17**

Run [the same-version restore test](../prototype/workspace-move.test.js) first. Then give a second operator a clean installation and an export. Compare event order, rule versions, accepted and refused changes, identity and visibility after an upgrade. Document each external connection that needs setting up again. On a real transport, use synthetic records to test concurrent writers, revocation, stale clients and recovery. Separately let another builder choose a public event file or an open feed and observe a correction. Distinguish consuming a public record from executing its original workflow. Do not promise production portability or privacy from the local test.

## Record a result

Use the [learning log](learning-log.md) and [observation sheet](observations.csv). Each row is one side of one cycle in one case. For total effort add each side’s active minutes once. Keep elapsed waiting time separate. Use blank for missing information and zero only when observed. Use anonymous IDs, fictional fixture values and no names, email addresses or original sensitive data.
