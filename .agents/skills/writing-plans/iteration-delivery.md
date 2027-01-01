# Delivering a Cells iteration

Apply these checks to Cells iterations, whether working inline or
coordinating implementers. Use the scenario and BDD guidance for changes
in product behaviour.

- **Before starting**, read the iteration design and any selected scenarios.
  Check the plan's terms against the relevant contexts in `docs/lexicon.md`
  when available. Use [ubiquitous-language](../ubiquitous-language/SKILL.md)
  for naming gaps. Ensure each task brief includes its rule, example,
  expected observations and acceptance test. Carry any translation between
  contexts in the global constraints.
- **For each example**, use [BDD automation](../bdd-automation/SKILL.md)
  and [test-driven development](../test-driven-development/SKILL.md).
  Capture its test boundary, command, meaningful failure and passing result
  in the task record. If it passes first, record the existing coverage and
  the reason to keep, replace or drop the test.
- **When a finding changes an agreed rule or design**, follow
  [Decisions during delivery](#decisions-during-delivery).
- **Before declaring delivery**, replay the first working example, run the
  acceptance checks and regression suite, and compare the results with the
  demonstration criteria. Update the iteration’s
  [verification notes](#record-verification-notes). Report what someone can
  now do, anything unverified, remaining questions and lexicon gaps.
  For each new or extended capability, [record delivery](../story-mapping/SKILL.md#keep-one-map-in-yaml)
  on its story card once verified. Include any limits on what changed.
  Keep any need for user research distinct from evidence that the code works.
  For each completed numbered iteration, including technical iterations,
  add or update one row in the [iteration ledger](../../../docs/iterations/README.md).
  Link the number and title to the iteration folder and summarise what
  actually happened in one sentence.

## Decisions during delivery

Fix defects and refactor within the approved design. An approach already
agreed with Matt, including a choice he explicitly delegated, can proceed
without another approval. A delegated internal mechanism has the scope
Matt gave it. Bring new decisions on rules, domain commands, events,
public APIs, coupling between bounded contexts or architectural patterns
to Matt. A clear requirement can still leave the remedy open.

Reproduce the finding and record the expected and observed result. For an
unagreed change, show Matt the evidence, the contract or boundary affected,
the viable alternatives and their trade-offs, and your recommendation.
Record the open decision in the task record or ledger. Hold only work that
depends on it and continue independent work. Keep the affected work open
until Matt decides or agrees to defer it. A reviewer verdict or a design
edit in the implementation diff does not record agreement.

After agreement, record it and align the affected design, plan and brief.
If the rule itself changes, return to [BDD discovery](../bdd-discovery/SKILL.md)
and update the agreed scenario with [BDD formulation](../bdd-formulation/SKILL.md).
Resume the affected work through its usual verification and review. Replay
the original reproduction. A final-review fix pass completed while the
decision was open does not cover the newly approved work.

## Exploratory testing

At final review, before declaring delivery, spend a few minutes using the
working product. Pick one risk to someone using the changed behaviour and
frame it as a question. For example, “Could I accidentally publish a Room
I started entering while the View was private?” Give the question to the
fresh reviewer if they can try it safely. Otherwise explore it yourself.

Use fictional data in an isolated, disposable test environment. Go beyond
the scripted scenarios and follow surprises. Vary realistic inputs, timing
or configuration, or combine actions that affect the same state. For example,
leave a draft open while publishing in another tab. Check what actually
became public before reloading or retrying.

As you move through the UI, follow up on anything that makes you hesitate.
Can you tell what to do next or find your way back? Does the screen respond
promptly and stay steady as you move around? Consider what would make sense
to someone seeing it for the first time, without knowing how it was built.

In the iteration’s [verification notes](#record-verification-notes), record
what you explored, what you observed and what you could not check. For a
finding, include the setup, steps, expected and actual results, and any
uncertainty. Link the notes from the delivery summary.

Triage findings with the final review under
[Decisions during delivery](#decisions-during-delivery). For fixes within
the approved design, follow
[BDD automation](../bdd-automation/SKILL.md#drive-one-example-at-a-time)
and TDD above. Check existing coverage before adding a regression test,
drive one example at a time and record the assertion that actually ran.
Repeat the original exploration after the fix and report the result
alongside the regression checks.

## Record verification notes

Create or update `verification.md` beside the iteration’s `design.md` and
`plan.md` in `docs/iterations/NNN-short-title/`. Keep the planned checks
and completion status in `plan.md` and link to the results. Use
[`docs/development/verification.md`](../../../docs/development/verification.md) for reusable local
and CI instructions and links to iteration records.

Record the tested revision and any working changes, the relevant environment,
the commands or manual steps, the observed results, and checks that failed,
were blocked or remain unverified. Link the CI run, report, or other retained
evidence before removing any scratch workspace. When a later run resolves
an outstanding check, identify the revision it tested and update the plan’s
status. Keep earlier results that explain what changed.

## Reviewing a changed rule

When an iteration changes an agreed rule or contract, update its maintained
description, executable example and affected user or API guidance in the
task that delivers the change. If the decision changes during delivery,
carry the agreed replacement into the affected task and review brief.

Give the reviewer the previous promise, the agreed replacement and the link
to the maintained rule. Ask “Where do we still promise the old behaviour?”
Check affected scenarios, test expectations, public interfaces and user
instructions, including relevant material outside the diff. Report each
current contradiction with its location and the promise it makes. Preserve
dated observations in the iteration’s `verification.md` so readers can see
what happened under each decision. A fix that restores the agreed rule
follows ordinary verification and review.
