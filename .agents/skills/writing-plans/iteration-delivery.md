# Delivering a Cells iteration

Apply these checks to changes in product behaviour, whether working inline
or coordinating implementers.

- **Before starting**, read the iteration design and the selected scenarios.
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
- **When a surprise changes the rule**, capture the concrete counterexample
  with [bdd-discovery](../bdd-discovery/SKILL.md). Identify who can decide it.
  Pause only dependent work. Keep separate stories out of the iteration.
  Once agreed, update the scenario with [bdd-formulation](../bdd-formulation/SKILL.md),
  align the design and plan, regenerate the affected brief and run the
  revised test. Never weaken the expected outcome to match the code.
- **Before declaring delivery**, replay the first working example, run the
  acceptance checks and regression suite, and compare the results with the
  demonstration criteria. Report what someone can now do, the evidence for
  each rule, anything unverified, remaining questions and lexicon gaps.
  Keep any need for user research distinct from evidence that the code works.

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

In the delivery summary, record the question, what you tried, what you
observed and what you couldn't check. For problems, include the setup and
steps to reproduce, expected and actual results, and any uncertainty.

Triage findings with the final review. For fixes, follow
[BDD automation](../bdd-automation/SKILL.md#drive-one-example-at-a-time)
and TDD above. Check existing coverage before adding a regression test,
drive one example at a time and record the assertion that actually ran.
Repeat the original exploration after the fix and report the result
alongside the regression checks.
