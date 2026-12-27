# Designing a Cells iteration

Use this during brainstorming for product behaviour and when a plan comes
directly from a spec. Reuse decisions, stories and scenarios people already
agreed. Keep small changes small. Skip this for purely mechanical work.

## Files for a numbered iteration

Keep a Cells iteration's design and implementation plan together in
`docs/iterations/NNN-short-title/`. Start at `001` and use the next number
after the highest assigned one for each new iteration. Use at least three
digits and keep the number and folder path stable as the work evolves.

- `design.md` records the scope, agreed behaviour or technical contract,
  and design decisions. Use the iteration number in the title.
- `plan.md` links to `design.md` and describes the tasks and verification
  for delivering it. Use the same number and title.
- `verification.md` records the iteration’s actual results and exploratory
  observations. Add or update it during delivery using the
  [verification notes convention](../writing-plans/iteration-delivery.md#record-verification-notes).
- If the team holds a [retrospective](../agent-retro/SKILL.md), record it
  in `retro.md` alongside `design.md` and `plan.md`. Create the file only
  when you have something to record.

Use the same layout for technical iterations. When work continues an
existing iteration, reuse its folder and update the relevant document.

## Start from the story map

Before brainstorming, trace the journey on the [Cells story map](../../../docs/story-map.yaml).
Check each card’s delivery and scope to see what people can already do.
Use [story-mapping](../story-mapping/SKILL.md) to extend the same map where
needed to see an end-to-end outcome and the choices around it.

## Select and flesh out the stories

In brainstorming, compare the mapped options against what the user needs
next. Agree the smallest set of stories that delivers a useful outcome
someone can try end to end. If a new idea comes up, put it under the
relevant journey step, or add a step if the journey was missing one.
Mark it as proposed until agreed and revisit the selection if it changes
what the slice can deliver. Keep unselected stories on the map.

For each selected story, describe who needs it, the situation that starts
it, what they do, the outcome they can observe, and where the story stops.
Keep proposed examples, assumptions and open questions on the map.
Carry the first working example, demonstration criteria and stopping
point into the iteration design. Reuse an existing design when continuing
an iteration. Keep proposals visible until agreed.

## Discover one story at a time

Bring each fleshed-out story to Example Mapping with its known examples,
scope and open questions.
Read the [product principles](../../../docs/VISION.md#product-principles) and
relevant [executable examples](../../../features). Compare them with the
story map and treat drafts as proposals. Use
[ubiquitous-language](../ubiquitous-language/SKILL.md) to look up terms in
the [lexicon](../../../docs/lexicon.md). If a definition is missing, use
established project words and flag the gap. Identify the bounded context.
At a boundary, describe the translation, such as which Spreadsheet fields
appear in an AT Protocol record. Keep modelling terms out of the user's
story unless users say them.

Use [bdd-discovery](../bdd-discovery/SKILL.md) for a short Example Mapping
conversation before choosing an implementation. Bring product, development
and testing perspectives. Identify assumptions when someone is absent.
For each rule, put a concrete fictional example under it. Try a case at
the boundary or a counterexample where it could change the rule. Record
questions with owners or the person needed, and split tangents into later
stories. Keep invented examples separate from observations and research.

Many rules suggest a split. Many examples under one rule may reveal another
rule. Update the story map when discovery changes the slice or turns up a
separate story. Where a question changes the outcome, resolve it or slice
that behaviour out. For a missing or disputed term, propose a definition
in its context and agree it one term at a time before changing the lexicon
or committing to a lasting name.

## Formulate the slice

Once the purpose and scope are agreed, key rules have examples and remaining
questions have owners, use [bdd-formulation](../bdd-formulation/SKILL.md).
Group the selected examples under explicit `Rule:` headings. Check BRIEF
and read each scenario back in user language. If a scenario exposes another
rule, return to Example Mapping. Keep a single source for each scenario.
Link to existing feature files or use fenced Gherkin in the design when there is
no feature suite. A scenario can guide a test in the project's own framework.

When an iteration changes an existing rule, state in `design.md` what someone
could expect before and what they can expect under the agreed rule. Link to
the feature’s `Rule:` or the focused test that checks the rule. Revise the
existing scenario when it describes the same case. Link to its executable
example so the next iteration can find it.

## Model the changes

When the discovered examples call for a change to domain behaviour or state,
use [domain-modelling](../domain-modelling/SKILL.md) before design approval.
Use the same examples to work out the command, aggregate boundary, invariants,
events and state changes. Show what a person can observe through a query or
across a context boundary. Return to Example Mapping if the model exposes a
product question, and carry the agreed changes into the design for planning.

## Illustrative example from the Spreadsheet draft

A coordinator needs to correct a mistaken link. Take unlinking from the
student's side first. A separate example can cover the parent's side.
If someone asks who may unlink, record the permission question for the
product owner and keep permission changes outside this example.

```gherkin
Feature: Correcting family links
  Rule: Unlinking removes the link from both ends and keeps both records
    Scenario: The coordinator removes Jo from Sam's parents
      Given student "Sam" is linked to parent "Jo"
      When the coordinator unlinks "Jo" from "Sam" in the Parents field
      Then "Sam" still has a student record without "Jo" in Parents
      And "Jo" still has a parent record without "Sam" in Students
```

The same acceptance test should catch either a lingering reverse link or
a deleted record. A test that checks only Sam's Parents field misses both
the reverse view and Jo's survival. The [worked domain model](../domain-modelling/references/unlink-records.md)
shows how one proposed command and event support this example.
