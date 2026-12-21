# Alberto Brandolini · EventStorming

Use a focused session when people disagree about the order of events, the owner of a decision or where a handoff completes. Invite people who do and understand that part of the work. Start with facts they recognise, named in the past tense. Give people space to contribute before settling the timeline. Capture disputed facts and gaps where they occur so a tidy picture preserves the questions. [Brandolini, *Introducing EventStorming*, sample chapter](https://samples.leanpub.com/introducing_eventstorming-sample.pdf). [Brandolini on when to enforce the timeline](https://virtualddd.com/heuristics/eventstorming-start-enforcing-the-timeline-when-everyone-added-their-domain-events/)

## Walk one sequence with the people involved

- Start with the same concrete example as discovery, and put its significant events in order. Try a troublesome alternative, such as two requests arriving together or an external system failing.
- Ask what caused each event. Walk back from the fact to the person or system, the command and what the actor needed to see before deciding. Time or another event can also trigger a response.
- When a fact triggers another action, describe the policy as “whenever this happens, someone or something requests this change”. Identify who acts, what they can see and how they know it worked. A policy can be manual.
- Look for the local responsibility that can make each decision with the facts available to it. Where two responses seem plausible, keep the question visible and validate it with an example before choosing an aggregate or external handoff.

These prompts adapt Brandolini’s new-feature walkthrough to a selected Cells story. The workshop can include facts from outside Cells. Decide later which facts belong in application history. When discussion moves from sequencing to examples of a particular rule, use [BDD discovery](../../bdd-discovery/SKILL.md) to work through them. [Brandolini, “Designing a new feature for a web app”](https://samples.leanpub.com/introducing_eventstorming-sample.pdf). [Kenny Schwegler on switching to Example Mapping](https://virtualddd.com/heuristics/eventstorming-switch-to-example-mapping-when-discussing-examples-of-a-rule/)

**Illustrative Cells question.** When someone says “the View was published”, one person may mean they requested publication and another may mean a reader could fetch the records. Put those moments on the timeline separately. Ask what the user sees if the local request succeeds but the external write fails. The answer shapes the command outcome, the external confirmation and the examples.
