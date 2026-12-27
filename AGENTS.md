# Working on Cells

Read the [vision](docs/VISION.md), [principles](docs/PRINCIPLES.md) and [decisions](docs/DECISIONS.md) for product context. Use the [README](README.md) to find the relevant documents.

When refactoring, keep the Cucumber scenarios passing, follow the [ADRs](docs/adrs/README.md) and apply the [backwards compatibility policy](docs/knowledge/README.md#backwards-compatibility).

## Product and discovery

- Keep the broad vision distinct from the audience or example used in any one experiment. Label illustrative scenarios as examples.
- Distinguish founder decisions, public accounts, hypotheses and direct observations. Cite the story ID, source and caveat from the [research data](docs/research/2026-12-17-desk-research/stories.csv). The stories paraphrase public accounts. Verify the source before public reuse.
- Preserve story and hypothesis IDs. Keep the dated research together. Record new observations in [observations.csv](docs/discovery/observations.csv) and interpretations in the [learning log](docs/discovery/learning-log.md).
- When assessing a [hypothesis](docs/discovery/hypotheses.csv), state the decision, the strongest contrary evidence and what would change the conclusion. Record changes to [experiment criteria](docs/discovery/experiments.md) before collecting results. Track interest, changes in routine and payment separately.
- Use fictional examples and anonymous case IDs. Keep credentials, mailing lists and identifiable research notes outside the repository.

## Designing product behaviour

Start with [story mapping](.agents/skills/story-mapping/SKILL.md) to find or build the map for the relevant user journey. Use [brainstorming](.agents/skills/brainstorming/SKILL.md) to choose an iteration from that map, add any new candidate stories, and flesh out the selected stories before [BDD discovery](.agents/skills/bdd-discovery/SKILL.md). Use [domain modelling](.agents/skills/domain-modelling/SKILL.md) when the examples call for changes to commands, events or aggregates. The [iteration guide](.agents/skills/brainstorming/iteration-design.md) describes the handoffs.

Keep each product or technical iteration's design and plan in its [numbered iteration folder](.agents/skills/brainstorming/iteration-design.md#files-for-a-numbered-iteration).

Use [BDD automation](.agents/skills/bdd-automation/SKILL.md) to turn agreed examples into executable checks and drive one scenario at a time during implementation.

## Landing page

Follow the [local instructions](landing-page/README.md). Edit source files in `landing-page/worker/`. Run `npm test` from `landing-page/` to check the site and regenerate its offline preview. Check the preview into Git with the source changes.
