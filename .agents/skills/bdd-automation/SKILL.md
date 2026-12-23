---
name: bdd-automation
description: Use when turning agreed BDD examples into executable acceptance tests, choosing test boundaries and drivers, or reviewing whether an acceptance test adds useful coverage.
---

# BDD Automation

Start with the agreed example, its business rule and what someone can
observe. Use [BDD discovery](../bdd-discovery/SKILL.md) for unsettled
behaviour and [BDD formulation](../bdd-formulation/SKILL.md) to write or
revise the Gherkin. Use [TDD](../test-driven-development/SKILL.md) for the
implementation loop.

## Decide what the test earns

Name the observable mistake the test should catch. Consider how likely the
behaviour is to regress, the impact if it does, and what existing tests
already prove. Weigh that against runtime, reliability and maintenance.
Check that the behaviour itself is still needed before automating it.

Choose the smallest boundary that can observe the mistake. Run rule
examples in process through the real application port, with controlled
collaborators at I/O ports. Use a real interface or dependency where
translation, wiring, persistence or browser behaviour is the risk. Drive a
new cross-component path with one thin journey and cover rule variations at
the application boundary. Keep customer-valuable examples visible and put
technical permutations in focused developer tests.

## Keep the example independent of the driver

Keep one business-language scenario and shared expectations. Let each
driver translate actions and read results through the interface it
exercises. Set up incidental preconditions cheaply. When navigation,
restart or delivery is under test, exercise that boundary and observe the
result there. A driver must never fall back to a direct call to make a
failing interface check pass.

Isolate scenario state. Synchronise on observable completion or controlled
signals. Assert the outcome and any state the rule promises to preserve.
Keep fixture mechanics, selectors and transport details in test support.
In Cells, follow the [Cucumber profiles and driver guidance](references/cells-runner.md).

## Drive one example at a time

1. Wire the next agreed scenario into the existing runner. Run it by itself
   before implementing its behaviour. Confirm it reaches the action or
   observation that demonstrates the missing behaviour. Undefined steps,
   fixture failures and earlier failures that skip later assertions give
   no evidence for those later outcomes.
2. Make the smallest change, rerun the same example, and refactor on green.
   If one example contains several new outcomes, drive them in focused
   increments when an earlier failure would otherwise hide them. Smaller
   tests can drive the implementation while the acceptance example stays
   red. Recheck the complete example before starting another.
3. Exercise affected interfaces with focused checks for the risks at those
   boundaries. Save the scenario or test name, boundary, command, meaningful
   failure and passing result with the task evidence. Report any outcomes
   or boundaries left unverified. Run the relevant regression gate before
   delivery.

### If the example passes on its first run

Find the existing coverage and ask what observable mistake the new test
would catch that the existing checks would miss.

- **Same outcome and failure mode.** Drop the duplicate. Replace the
  existing test if the new one expresses the rule more clearly or proves it
  at lower cost with equivalent coverage.
- **Distinct rule, failure mode or boundary.** Keep it if the extra
  confidence justifies the cost. A crash before confirmation can merit its
  own check when existing restart coverage starts after confirmation.

Confirm the test reaches the behaviour it claims. If its sensitivity remains
unclear after deciding it is worth keeping, temporarily introduce the
specific regression in a disposable copy. Check that the intended assertion
fails, then restore the original behaviour and verify green. Record an
initial pass as existing behaviour and distinguish a deliberate sensitivity
check from a failure observed before implementation.

## Sources

- [Matt Wynne's writing-tests skill](https://github.com/mattwynne/skills/blob/0710d19d35e830e7f59ac8cc62b53e6dfd8f43ac/skills/writing-tests/SKILL.md)
  for test value and cost, isolation and outside-in feedback.
- [Memba's BDD automation skill](https://github.com/mattwynne/memba/blob/6bb9f852a359af87e6bb2f50662f8a44e04c9d82/.pi/skills/bdd-automation/SKILL.md)
  for shared examples, test drivers and choosing execution boundaries.
