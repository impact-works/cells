# Delivering a Cells iteration

Apply these checks to changes in product behaviour, whether working inline
or coordinating implementers.

- **Before starting**, read the iteration design and the selected scenarios.
  Check the plan's terms against the relevant contexts in `docs/lexicon.md`
  when available. Use [ubiquitous-language](../ubiquitous-language/SKILL.md)
  for naming gaps. Ensure each task brief includes its rule, example,
  expected observations and acceptance test. Carry any translation between
  contexts in the global constraints.
- **For each example**, follow [test-driven-development](../test-driven-development/SKILL.md).
  Capture the scenario name, test command, observed failure and passing
  result in the task record. Check each observable consequence, including
  what must stay unchanged. If the outcome already works, record the
  existing evidence and avoid redundant implementation.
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
