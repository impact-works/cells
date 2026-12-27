---
name: bdd-formulation
description: Use when writing or reviewing Gherkin, including naming features, rules and scenarios or checking their titles against the lexicon.
---

# BDD Formulation

Formulation is the craft of writing Gherkin that serves as
living documentation. Good scenarios are concrete examples
of business rules, not test scripts.

## Check the titles against the lexicon

Before writing or revising Gherkin, read the [Cells lexicon](../../../docs/lexicon.md)
and apply the [ubiquitous language check for titles](../ubiquitous-language/SKILL.md#gherkin-titles).
Read the `Feature:`, `Rule:` and `Scenario:` titles together, with the steps hidden.

- Name the capability in the Feature, state the constraint in the Rule and
  name the particular circumstances in the Scenario. Keep fictional names,
  Table names and example values in the Background and steps.
- Match every noun and verb in the titles to an agreed entry in its context.
  If a word is missing, rephrase without losing the distinction or agree
  a new entry with the human guide before using it.
- Repeat the check after editing and before handing examples to automation.
  When reviewing existing Gherkin, flag each gap against its title.

## Name scenarios like Friends episodes

Imagine saying **“The one where…”** before the scenario title.
**Never write those words in the title.** Complete the thought with
the context and action that distinguish this example. Leave the outcome
to the `Then` steps.

For example, think “The one where someone publishes one of two Default
Views”. Write only `Scenario: Someone publishes one of two Default Views`.

## Core Habit

When examples reveal a rule, make the rule visible in the
feature file: group related scenarios under a `Rule:` keyword
that states the rule they illustrate.

```gherkin
Feature: Publishing a Default View

  Rule: Publishing one Default View does not publish the others

    Scenario: Someone publishes one of two Default Views
      Given Matt administers a Database with private Tables "Rooms" and "Tenants"
      When Matt publishes the Rooms Default View
      Then anyone can read the published Rooms
      And the Tenants Default View stays private
```

## BRIEF Check

From Seb Rose, scenarios should be:

- **B**usiness language: terms stakeholders understand.
- **R**eal data: vivid, concrete examples.
- **I**ntention revealing: say what matters, not how the UI works.
- **E**ssential: every line serves the rule.
- **F**ocused: one rule per scenario, short enough to read.

## Declarative Steps

Steps should say *what* the business does, in its own
words, not *how* someone drives the UI or the code.

**Declarative** (good): steps express business intent.

```gherkin
Given an order "A123" has been dispatched
When I archive dispatched orders
Then order "A123" should be archived
```

**Imperative** (bad): steps spell out mechanics.

```gherkin
Given I run "orders create A123"
And I run "orders dispatch A123"
When I run "orders archive --dispatched"
Then I run "orders list" and the output does not contain "A123"
```

Signs of imperative steps:

| Smell | What it looks like | Why it's bad |
|-------|--------------------|-------------|
| **Shell commands in steps** | `When I run "orders create ..."` | Steps are coupled to the CLI, not the domain |
| **Output parsing** | `Then the output contains "..."` | Tests the rendering, not the behaviour |
| **Multi-step mechanics** | Many steps to set up one domain state | The business rule is buried in noise |
| **UI/CLI navigation** | "I type", "I press", "I see" | Not domain language |
| **No domain nouns** | Generic words like "output", "command", "result" | The domain's language is absent |

The test, from the Cucumber docs: **would this wording need
to change if the implementation changed?** If yes, rewrite
the step with the domain's words. If the project keeps a
lexicon, use its terms (see the `ubiquitous-language`
skill).

## Guidelines

- Use `Rule:` for a business/domain rule, not an implementation mechanism.
- If a scenario discovers a new rule, add or split out a new `Rule:` section.
- If a scenario appears to illustrate multiple rules, split it.
- Prefer several small `Rule:` groups over one long pile of loosely related scenarios.
- Carry one consistent narrative through a feature where possible.
- Put cross-cutting assertions, such as output or logging, on existing scenarios rather than in separate rules.

## Review Questions

- What rule does this scenario prove?
- Does the Scenario title read naturally after an imagined “The one where…”?
- Does it distinguish this case without giving away the outcome or naming the example data?
- Which lexicon entry covers each noun and verb in the three titles?
- Is every line essential?
- Is the data concrete and business-readable?
- Would any step's wording change if the implementation changed?
- Would a feature with no `Rule:` sections be clearer if its rules were extracted?

Use [BDD automation](../bdd-automation/SKILL.md) to turn agreed scenarios
into executable checks through the appropriate test boundaries.

## Sources

- [Cucumber School, BDD with Cucumber](https://cucumber-school.github.io/scripts/bdd-with-cucumber/index.java.shots.html) on naming scenarios like Friends episodes.
- Cucumber docs, "Writing Better Gherkin" (cucumber.io/docs/bdd/better-gherkin/).
- "Declarative vs Imperative Gherkin Scenarios" (itsadeliverything.com).
