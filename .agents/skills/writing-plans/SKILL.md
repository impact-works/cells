---
name: writing-plans
description: Use when turning a design or requirements into an iteration plan with testable tasks, before implementation.
---

# Writing Plans

## Overview

Write implementation plans for an engineer who has not seen this codebase or this spec. Assume they write idiomatic code in the project's language once they know the exact interface and the exact test, and that they will make a reasonable choice wherever the plan leaves one open. What they cannot know is what you decided: which files, which names and signatures, which values from the spec, which tests prove each task. Document those. Give them the whole plan as bite-sized tasks. DRY. YAGNI. TDD. Frequent commits.

**Announce at start:** "I'm using the writing-plans skill to create the implementation plan."

**Context:** If working in an isolated worktree, it should have been created via the `using-git-worktrees` skill at execution time.

**Where it goes.** Save `plan.md` beside `design.md` in the
[numbered iteration folder](../brainstorming/iteration-design.md#files-for-a-numbered-iteration).
Use the same iteration number and title, and link to `design.md` from the
plan's **Spec** field. Follow any location the user requests. Put planned
checks in the plan and link to the iteration’s `verification.md` for
[observed results](iteration-delivery.md#record-verification-notes).

## Plan by behaviour

For product behaviour, check the design against [the iteration guide](../brainstorming/iteration-design.md).
If starting from requirements alone, reuse any stories and scenarios already
agreed. If story selection or scope is still open, follow the iteration guide
to establish the map and select and flesh out the stories in brainstorming.
Use [bdd-discovery](../bdd-discovery/SKILL.md) on each scoped story with missing
rules or examples, then [bdd-formulation](../bdd-formulation/SKILL.md) to express
agreed examples. Use [ubiquitous-language](../ubiquitous-language/SKILL.md)
for all domain names, including interfaces and test names. Resolve blocking
questions with the person who owns the decision or agree a smaller slice.

For state-changing stories, carry the applicable commands, events and
aggregate changes from the design into the tasks that exercise them. If the
example still needs a model, use [domain-modelling](../domain-modelling/SKILL.md)
before splitting the work into tasks. Include checks against prior event
history when an existing stream or event changes.

When a task changes an agreed rule or contract, include its old and new
promise, the maintained rule’s location and the affected tests and guidance
in that task’s brief. See [reviewing a changed rule](iteration-delivery.md#reviewing-a-changed-rule).

Order tasks by demonstrable outcomes. Keep the changes across layers needed
for one example together. Use [BDD automation](../bdd-automation/SKILL.md)
to choose the test boundary and focused command for each example. Give each
example its own test cycle even when several belong in one task.
Split independent work into separate iterations
when each can deliver value on its own. Keep deferred stories out of scope.
For technical work without a domain change, use the relevant technical
contract and omit the story and scenario fields.

## File Structure

Before defining tasks, map out which files will be created or modified and what each one is responsible for. This is where decomposition decisions get locked in.

- Design units with clear boundaries and well-defined interfaces. Each file should have one clear responsibility.
- You reason best about code you can hold in context at once, and your edits are more reliable when files are focused. Prefer smaller, focused files over large ones that do too much.
- Files that change together should live together. Split by responsibility, not by technical layer.
- In existing codebases, follow established patterns. If the codebase uses large files, don't unilaterally restructure - but if a file you're modifying has grown unwieldy, including a split in the plan is reasonable.

This structure informs the task decomposition. Each task should produce self-contained changes that make sense independently.

## Task Right-Sizing

A task is the smallest unit that carries its own test cycle and is worth a
fresh reviewer's gate. When drawing task boundaries: fold setup,
configuration, scaffolding, and documentation steps into the task whose
deliverable needs them; split only where a reviewer could meaningfully
reject one task while approving its neighbor. Each task ends with an
independently testable deliverable.

## Step Granularity

**Each step is one action with a checkable result:**
- "Write the failing test" - step
- "Run it to make sure it fails" - step
- "Implement the minimal code to make the test pass" - step
- "Run the tests and make sure they pass" - step
- "Commit" - step

## Plan Document Header

**Every plan MUST start with this header:**

```markdown
# Iteration NNN · [Title] implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** [One sentence describing what this builds]

**Architecture:** [2-3 sentences about approach]

**Tech Stack:** [Key technologies/libraries]

**Spec:** [Iteration design](design.md)

**Iteration:** [Story and outcome, context, scenario source, deferred stories and owners of remaining questions]

## Global Constraints

[Agreed terms by context, boundary translations and rules shared by tasks]

[The spec's project-wide requirements — version floors, dependency limits,
naming and copy rules, platform requirements — one line each, with exact
values copied verbatim from the spec. Every task's requirements implicitly
include this section.]

## Review Focus

[List the most consequential edge cases implied by the rules. Add checks
for agreed outcomes to the owning task. Return undecided behaviour to
discovery. Do not turn an assumption into an acceptance criterion.]

---
```

## Task Structure

````markdown
### Task N: [Observable outcome]

**Acceptance:** [Context, rule, scenario name and source, concrete starting
state, action and expected observations, and the test that proves them]

**Files:**
- Create: `exact/path/to/file.py`
- Modify: `exact/path/to/existing.py`
- Test: `tests/exact/path/to/test.py`

**Interfaces:**
- Consumes: [what this task uses from earlier tasks — exact signatures]
- Produces: [what later tasks rely on — exact function names, parameter
  and return types. A task's implementer sees only their own task; this
  block is how they learn the names and types neighboring tasks use.]

- [ ] **Step 1: Write the failing test**

```python
def test_specific_behavior():
    result = function(input)
    assert result == expected
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pytest tests/path/test.py::test_name -v`
Expected: FAIL because [the observed outcome differs from the scenario]

- [ ] **Step 3: Implement `function(input: InputType) -> ResultType` in `exact/path/to/file.py`**

One line on the approach when the signature and the test leave a choice
(which library call, which data structure); a code block only for an
algorithm they do not determine.

- [ ] **Step 4: Run test to verify it passes**

Run: `pytest tests/path/test.py::test_name -v`
Expected: PASS

- [ ] **Step 5: Verify the complete example and run the regression suite**

Run: [exact commands]
Expected: [observable outcomes and passing suite]

- [ ] **Step 6: Commit**

```bash
git add tests/path/test.py src/path/file.py
git commit -m "add specific feature"
```
````

## What a Step Contains

A step is done when the implementer can write exactly one reasonable thing
from it. That is the whole requirement: unambiguous, not complete. Each kind
of step carries what makes it unambiguous and nothing more:

- **A test step:** the test's name and its assertions, as code, with the
  spec's exact values in them.
- **A code step:** the exact signature (name, parameters, return type), the
  file it lives in, and the specific values the spec pins. The implementer
  writes the body. A body appears only for an algorithm the signature and
  tests do not determine, or for exact copy the spec fixes.
- **A verification step:** the command to run and the output that means it
  passed.
- **A reference to another task:** that task's Interfaces block says what
  to use; the plan does not repeat that task's code.

A plan is the set of decisions the implementer cannot make alone. A plan
longer than the code it describes has written the code instead. Lines that
decide nothing ("TBD", "handle edge cases", "add appropriate validation",
"write tests for the above", a type or function no task defines) are the
opposite failure, and the self-review catches both.

## Self-Review

After writing the complete plan, look at the spec with fresh eyes and check the plan against it. This is a checklist you run yourself — not a subagent dispatch.

**Iteration coverage.** Trace every in-scope rule through its selected
scenarios to tasks, assertions and verification commands. Check the reverse
direction for invented requirements. Make sure each task brief carries its
own acceptance details. Include the final demonstration and regression
checks in the plan. Use the context's terms consistently across scenarios,
tests, code and user-facing language.

**1. Spec coverage:** Skim each section/requirement in the spec. Can you point to a task that implements it? List any gaps.

**2. Step scan:** Every step must let the implementer write exactly one reasonable thing, and no step may carry more than that: a line that decides nothing is a gap, a function body the signature and tests already determine is a transcript. Fix both.

**3. Type consistency:** Do the types, method signatures, and property names you used in later tasks match what you defined in earlier tasks? A function called `clearLayers()` in Task 3 but `clearFullLayers()` in Task 7 is a bug.

**4. Review Focus:** For each input class or failure mode the spec implies, is there a task whose tests exercise it? The most consequential uncovered ones go in the Review Focus section, and each line there gets its test added to the owning task. An empty section means you checked and found none, not that you skipped the check.

**5. Proportion:** Compare the plan's length to the spec's. A plan several times longer than the spec it implements is a transcript of the program, not a plan. If code blocks are most of the document, replace bodies with signatures, test names and assertions, and check that each step is still unambiguous.

If you find issues, fix them inline. No need to re-review — just fix and move on. If you find a spec requirement with no task, add the task.

## Execution Handoff

Pass the iteration document and scenario sources with the plan. Both
execution methods use [the delivery checks](iteration-delivery.md).

After saving and self-reviewing the plan, link it for your human partner
to read. If they have already explicitly supplied an execution method, ask
them to review the plan and confirm it captures what they want; wait for that
review before implementation, then use the preserved method. Otherwise, ask
them to review the plan and choose an execution method before implementation.

Offer only execution methods available and allowed in this session. When
delegation is unavailable, use inline execution with a separate self-review.

**When no execution method has already been supplied:**

**"The iteration plan is ready for review. Which execution approach would you prefer?**

- **Subagent-driven** - A fresh subagent implements each task and a fresh reviewer checks it before the next one starts, then a whole-branch review at the end. This costs a fresh context per task and per review.
- **Native** - I implement every task in this session, then one fresh reviewer on a top-tier model checks the whole branch if delegation is available and authorised. Otherwise I do a separate self-review. This runs well with a mid-tier session model.

Both approaches [prefer reviewers from a different provider](../requesting-code-review/reviewer-selection.md) when a suitable model is available and delegation is authorised.

**For this plan I recommend <one of the two>, because <one sentence from the plan: how much the tasks depend on each other's interfaces, how many there are, what a shipped mistake would cost>. Does the plan capture what you want, and which approach should we use?"**

**When an execution method has already been supplied:**

**"The iteration plan is ready for review. Does it capture what you want?"**

**If Subagent-driven chosen:**
- **REQUIRED SUB-SKILL:** Use subagent-driven-development

**If Native chosen:**
- **REQUIRED SUB-SKILL:** Use executing-plans
