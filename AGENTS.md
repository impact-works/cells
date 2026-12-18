# Working on Cells

Read the [vision](docs/VISION.md), [principles](docs/PRINCIPLES.md) and [decisions](docs/DECISIONS.md) for product context. Use the [README](README.md) to find the relevant documents.

## Product and discovery

- Keep the broad vision distinct from the audience or example used in any one experiment. Label illustrative scenarios as examples.
- Distinguish founder decisions, public accounts, hypotheses and direct observations. Cite the story ID, source and caveat from the [research data](docs/research/2026-12-17-desk-research/stories.csv). The stories paraphrase public accounts. Verify the source before public reuse.
- Preserve story and hypothesis IDs. Keep the dated research together. Record new observations in [observations.csv](docs/discovery/observations.csv) and interpretations in the [learning log](docs/discovery/learning-log.md).
- When assessing a [hypothesis](docs/discovery/hypotheses.csv), state the decision, the strongest contrary evidence and what would change the conclusion. Record changes to [experiment criteria](docs/discovery/experiments.md) before collecting results. Track interest, changes in routine and payment separately.
- Use fictional examples and anonymous case IDs. Keep credentials, mailing lists and identifiable research notes outside the repository.

## Landing page

Follow the [local instructions](landing-page/README.md). Edit source files in `landing-page/worker/`. Run `npm test` from `landing-page/` to check the site and regenerate its offline preview. Check the preview into Git with the source changes.
