# Retro · 009 · One Cells application

Scope and goals · 30–31 December 2026, Vancouver time. From the [plan](plan.md) through [PR #1](https://github.com/impact-works/cells/pull/1) and initial Mac feedback. Give Clara one local application where she can edit a private Table and share a read-only View. Keep setup simple, private data safe and feedback fast.

Participants · The facilitator integrated the work. The design reviewer, adapter implementer, adapter reviewer, publishing reviewer, whole-branch reviewer and review-fix implementer each contributed to all four rounds. They reported no nested delegates. BB declined delivery to the archived 008 feedback and terminology thread and its side chat in round 1. Both are missing from all four rounds. Their [earlier walkthrough notes](../008-create-an-organization-locally/verification.md#mac-walkthrough) are historical evidence only. Matt’s comments below come from his subsequent 009 Mac trial.

## Objective

The [design](design.md) followed Clara from sign-in to an edit and Nina to a public link. The working standalone grid had been absent from the signed-in Database. Reusing it closed that gap. The [verification record](verification.md) covers both local startup modes, repeat seeding, 32 shared scenarios across four drivers and 35 browser tests. Local runs used Linux binaries. Ubuntu CI covered Compose.

- The design review found no blockers to planning. The adapter review later caught an ambiguity in both confirmations. Clara could see two names but could not tell which one would be public. The revised previews label the private Database and name the publisher.
- Adding Birch Hill during provider consent exposed a stale confirmation in the [browser journey](../../../packages/acceptance/browser.test.ts) (`bbdb8db`). A paused Hills write also stalled a private Bus stops edit. The publishing reviewer reproduced the stall with a fake connection and verified the fix at `c69dfae`.
- After a green Ubuntu run, whole-branch review found that Bus stops and Busstops could share a grant filename on a case-insensitive filesystem. A failed approval also reserved Hills across restart. The [host tests](../../../packages/host/tests/organizations.test.ts) in `966cd68` simulate case folding and distinguish an empty history from a committed approval whose reply was lost.
- Matt liked the readable public URL and folded AT Protocol details. He noticed a flicker between Tables and had trouble finding the dashboard from a Database. His trial leaves the full Mac restart and grant checks unconfirmed.

## Reflective

The design reviewer felt reassured that Clara could distinguish two Hills Views. Both that reviewer and the adapter reviewer were surprised she could still be unsure what Nina would see. The latter found “Published by Wildflower” in the story map especially useful for explaining the fix.

The adapter implementer described the false confidence of a passing consent test until Playwright waited for a revised summary that never appeared. The publishing reviewer was surprised that signing out mid-approval could leave a reusable grant while Hills still looked private. Both valued replaying the interruption and seeing Clara regain control.

The whole-branch reviewer found it rewarding to turn a Mac risk into a portable test on Linux. For the fix implementer, seeing a different Table unexpectedly get `hills2` made the effect of a failed approval tangible. The satisfying part was reclaiming that address while preserving a committed approval after a lost reply.

## Interpretive

The design and adapter reviewers distinguished identifying the right Table from predicting what Nina will see. The [browser](../../../packages/acceptance/support/browser.ts) and [MCP](../../../packages/acceptance/support/mcp.ts) checks shared expectations from the preview. Both could agree while the disclosure remained ambiguous. The story example gave reviewers an independent reference. A first-time administrator’s understanding remains untested.

The two accounts of consent are complementary. Organization creation supplied an existing flow. Publication introduced a Table that could change during the wait. Pausing the flow exposed that extra risk. Following a failure with a second action revealed the abandoned reservation. Following two distinct links down to their grant files exposed a platform assumption. Keep these focused experiments alongside live tests. External provider consent and live grant revocation remain unverified.

As facilitator, I saw a similar gap in the walkthrough. Opening a bookmark and checking the resulting grid gave us little evidence about finding the way back or how a Table switch felt. Matt’s Mac trial supplied that evidence. We do not know how often other people would encounter either issue.

## Decisions

Proposals from the four rounds, with A4 from the facilitator based on Matt’s trial.

### A1 · Ask what could change while someone waits

A change during consent left Clara without a revised preview, and a failed approval could take another Table’s address.
Add a prompt to a short list of questions for [BDD discovery](../../../.agents/skills/bdd-discovery/SKILL.md) to surface missing examples and rules — “Are there any points where something could change while someone is waiting, and if so, what should happen when they resume or try again?”

### A2 · Predict what the reader sees

Both previews passed their checks while leaving Clara to guess which names would become public.
Ask a fresh reviewer to predict Nina’s page from the confirmation alone, then compare the prediction with the signed-out page, including what stays private.

### A3 · Try two similar names

Bus stops and Busstops had distinct public links but could share a grant file on a Mac.
Trace a confusing pair from screen to storage during design, then test that changing one leaves the other untouched.

### A4 · Walk back from a bookmark

Our walkthrough reached the right grid but missed the flicker between Tables and the hard-to-find way home.
During desktop and phone reviews, start at a bookmarked Table and check whether someone can switch Tables smoothly and find the dashboard unaided.

## Human priorities

Matt chose a broader version of A1 first. Skills builder added Liz Keogh’s context, outcome and interaction questions to [BDD discovery](../../../.agents/skills/bdd-discovery/SKILL.md#exploring-a-concrete-example) in [`f09fa71`](https://github.com/impact-works/cells/commit/f09fa71a28d2a07da352d56330d54c2ff15f3c04) on `main`. Use the questions when they help explore a concrete example in the language of the story. Matt wanted no quota and no sharing-specific prompts.

Matt then approved broader versions of A4 and A2. Skills builder updated [exploratory testing](../../../.agents/skills/writing-plans/iteration-delivery.md#exploratory-testing) and [reviewer guidance](../../../.agents/skills/requesting-code-review/code-reviewer.md) in [`8524d4a`](https://github.com/impact-works/cells/commit/8524d4a1244b4340afbb88495b4da2a15ad0dbb2) on `main`. Explore whether people can find the next action and the way back, and how the interface responds as they move around. Reviewers predict observable behaviour from the agreed examples before checking the code and tests for shared assumptions. A3 remains a proposal.
