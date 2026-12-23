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

Iteration 001 covers the first private Table. Its [design](docs/iterations/001-first-private-table/design.md) and [implementation plan](docs/iterations/001-first-private-table/plan.md) live together.

The [domain model](docs/domain-model.md) describes how the private Table demo works and which behaviours are still planned. The [lexicon](docs/lexicon.md) defines the terms used in the [executable examples](tests/features/private-table.feature).

The [architecture decision records](docs/adrs/README.md) explain how the application, React front end and MCP server fit together and how we’ll test them. The [React component research](docs/react-components.md) proposes a way to reuse editors across Tables.

### Run the local private Table demo

Use Node.js 24 or later. From the repository root:

```sh
npm ci
npm run build
npm start
```

Open [Cells on this machine](http://127.0.0.1:4173). For the fictional example, create the Wildflower Organization, the Wildflower Ski Days Database and the Kids Table. Click **Add record**, type **Sam** into **Name**, then press Enter or click out of the draft. Escape cancels a draft. If a save fails, **Retry save** sends the same draft again. Restart Cells and follow the same path from home to reopen the Table.

Using the browser’s Back button or reloading can discard an unsaved draft without warning. Save the draft before using either.

The launcher takes an optional SQLite file, fake Account and loopback port, in that order. The default file is `cells.sqlite`, the default Account is `colleen` and the default port is `4173`. Use only fictional data and open a given file in one host process at a time. For the access example, stop Colleen’s host and run `npm start -- cells.sqlite matt`. Open the same Kids URL to see **Table unavailable**.

To read the same SQLite history from an MCP client, stop the HTTP host and configure the client to launch this command from the repository root:

```sh
npm --silent run mcp -- cells.sqlite colleen
```

The silent npm flag keeps the lifecycle banner out of stdio protocol traffic. Discover the saved path with `list_organizations`, `list_databases` and `list_tables`, then call `open_table` with those IDs.

The demo provides local fake Accounts, Organization access checks and the first saved row with the Text Primary field **Name**. Sign-up, schema changes, editing saved records, sharing and publishing are outside this slice.

Install Chromium once to run the browser checks:

```sh
npx playwright install chromium
npm run test:browser
```

That command builds the UI, runs the shared scenarios through Chromium, and checks draft recovery and the React-to-MCP restart. The browser tests start isolated hosts on ephemeral loopback ports. Run `npm run typecheck`, `npm run unit`, `npm test`, `npm run test:direct:file` and `npm run test:mcp` for the other checks.

Set `CELLS_CHROMIUM_EXECUTABLE` to the absolute path of an existing Chromium executable to use it for the browser checks.

### Publish the Rooms View on your laptop

Use Node.js 24, npm and a running local Docker engine with Compose v2. On Apple Silicon, enable support for running Linux amd64 images in Docker. Only Group Host uses emulation. The first run downloads the images and builds the local identity service, which can take several minutes.

From the repository root, run

```sh
npm ci
npm run demo
```

Follow the printed link to **NCLT → 606 Arts Space → Rooms**. You're Matt, the administrator of a fictional Organization. Metal studio, Wood studio and Gallery start private. Choose **Publish**, review the summary and confirm. Wait for **Public · Published**. Anyone on this machine can now read and copy the Names, including future additions. Use only fictional data.

Leave Cells open. In a second terminal in the same checkout, run

```sh
npm run --silent demo:yaml
```

The [website script](scripts/rooms-yaml.mjs) reads directly from Group Host without a grant. It prints the three IDs and Names in stable ID order. Add **Pottery studio** in Cells, press Enter, wait for Published and run the YAML command again. Look for a fourth Room alongside the original three IDs.

**Cleanup and recovery.** Ctrl+C stops the UI. The Docker services stay up. Run `npm run demo` to reopen the same healthy demo. To discard the local network, records and credentials, stop the UI and run `npm run demo:reset`. Use reset if Docker lost its disposable state or the grant was interrupted during refresh. The next launch starts private again.

Keep ports 4173 and 42600 free. Stop the SQLite demo first. Run one launcher at a time and keep the owner-only credentials under `~/.cells/cells-rooms-demo/` private. If you interrupt setup, try the same command again. A partial setup will ask you to reset. A failed Docker build may need a retry after checking Docker's internet access to npm, Docker Hub and GitHub Container Registry.

See the [004 design](docs/iterations/004-local-atproto/design.md), [plan](docs/iterations/004-local-atproto/plan.md), [live test instructions](docs/iterations/003-publish-the-rooms-view/reproduce.md) and [publication examples](tests/features/publish-rooms.feature). The regular SQLite and Cucumber checks still run without Docker.

### Run the private AT Protocol storage experiment

The optional [emmett-atproto adapter](packages/emmett-atproto/README.md) stores Cells history in a private AT Protocol Space. The [iteration 002 runbook](docs/iterations/002-emmett-atproto/reproduce.md) provisions a disposable local reference PDS and runs the same four application scenarios plus protocol and cold-replay checks. Use fictional data only.

## Background

The [December 2026 research memo](docs/research/2026-12-17-desk-research/discovery-memo.md) draws on 34 public accounts and five studies. The [persona review](docs/research/2026-12-17-desk-research/personas-and-evidence.md) suggests who to interview. Browse the [story library](docs/research/2026-12-17-desk-research/story-library.html) or inspect the [source data](docs/research/2026-12-17-desk-research/stories.csv) for each account and its limitations.

The [founding vision](docs/archive/founding-vision.md) records the original ideas about social data, possible users and positioning.

## Landing page

Try changing a show date in the [hosted preview](https://impact-works.github.io/cells/) or download the [offline homepage](landing-page/preview.html) and [pricing page](landing-page/pricing.html) into the same folder. The examples illustrate the product idea with fictional data. The [landing page README](landing-page/README.md) covers local development, tests, signup handling and the proposed messaging experiment.

## Licence

Cells is available under the [MIT License](LICENSE). The bundled DM Sans fonts use the SIL Open Font License, included with the [demo UI](packages/ui/src/fonts/OFL.txt) and [landing page](landing-page/worker/OFL.txt).
