# Cells · Social data

Cells aims to make building software as easy as building a spreadsheet. You could share a single cell, decide who can change it, and let someone else build on it in a tool of their own.

Imagine a band sharing its tour dates. A fan builds a local gig guide that follows changes to the dates. The band keeps its fees private. Neither needs to know how the other’s software works.

## Who to talk to next

Find someone who maintains a spreadsheet or small app that somebody else relies on. Ask them to **walk you through the last update someone else needed**. Then ask the person on the other end about the same change, separately. Include people happy with how it works today.

The [interview guide](docs/discovery/interview-guide.md) includes an invitation. [E1](docs/discovery/experiments.md#e1--reconstruct-recent-handoffs) asks whether the work recurs often enough for both people to come back and try a different way. Record [what happened](docs/discovery/observations.csv) and [what we learned](docs/discovery/learning-log.md) separately.

## Product direction

Start with the [vision](docs/VISION.md) and [product principles](docs/PRINCIPLES.md). The [decision record](docs/DECISIONS.md) explains our choices. We’ve sketched [three reasons someone might switch](docs/strategy/benefit-ideas.md). The [hypotheses](docs/discovery/hypotheses.csv) and [experiments](docs/discovery/experiments.md) describe how to test those ideas.

The [source-to-shared-data story map](docs/story-maps/from-source-to-shared-data.md) traces how people bring data into Cells, share it, and put it to work in other tools. Wildflower and 606 illustrate two ways through the map.

## Building Cells

The [architecture decision records](docs/adrs/README.md) explain how the application, React front end and MCP server fit together and how we’ll test them. The [React component research](docs/react-components.md) proposes a way to reuse editors across Tables.

## Background

The [December 2026 research memo](docs/research/2026-12-17-desk-research/discovery-memo.md) draws on 34 public accounts and five studies. The [persona review](docs/research/2026-12-17-desk-research/personas-and-evidence.md) suggests who to interview. Browse the [story library](docs/research/2026-12-17-desk-research/story-library.html) or inspect the [source data](docs/research/2026-12-17-desk-research/stories.csv) for each account and its limitations.

The [founding vision](docs/archive/founding-vision.md) records the original ideas about social data, possible users and positioning.

## Landing page

Try changing a show date in the [hosted preview](https://impact-works.github.io/cells/) or download the [offline homepage](landing-page/preview.html) and [pricing page](landing-page/pricing.html) into the same folder. The examples illustrate the product idea with fictional data. The [landing page README](landing-page/README.md) covers local development, tests, signup handling and the proposed messaging experiment.

## Licence

Cells is available under the [MIT License](LICENSE). The bundled DM Sans fonts use the [SIL Open Font License](landing-page/worker/OFL.txt).
