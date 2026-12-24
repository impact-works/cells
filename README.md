# Cells · Social data

Cells aims to make building software as easy as building a spreadsheet. You could share a single cell, choose who can change it and let someone build on it in their own tool.

For example, a band shares its tour dates. A fan’s gig guide follows changes automatically. The band keeps its fees private.

## Who to talk to next

Find someone who maintains a spreadsheet or small app others rely on. Ask them to **walk you through the last update someone else needed**. Interview the recipient separately about the same change. Include people happy with today’s process.

Use the [interview guide and invitation](docs/discovery/interview-guide.md). [E1](docs/discovery/experiments.md#e1--reconstruct-recent-handoffs) asks whether the exchange recurs often enough for both people to return and try another way. Record [observations](docs/discovery/observations.csv) separately from [interpretations](docs/discovery/learning-log.md).

## Product direction

- [Vision](docs/VISION.md), [principles](docs/PRINCIPLES.md) and [founder decisions](docs/DECISIONS.md)
- [Three reasons someone might switch](docs/strategy/benefit-ideas.md), [hypotheses](docs/discovery/hypotheses.csv) and [experiments](docs/discovery/experiments.md)
- [Story map](docs/story-maps/from-source-to-shared-data.md) for bringing data into Cells, sharing it and using it elsewhere. Wildflower and 606 illustrate two paths.

## Building Cells

Start with the [domain model](docs/domain-model.md), [lexicon](docs/lexicon.md) and [architecture decisions](docs/adrs/README.md). The [React research](docs/react-components.md) proposes reusable editors.

**Use fictional data only.** Both demos run locally on port 4173 by default. Stop one before starting the other. From the repository root, install dependencies with Node.js 24 and npm.

```sh
npm ci
```

### Run the local private Table demo

```sh
npm run build
npm start
```

Open [Cells](http://127.0.0.1:4173) as Colleen. Create **Wildflower → Wildflower Ski Days → Kids** (Organization → Database → Table). Choose **Add record** and type **Sam** in **Name**, the only Field.

- Enter or clicking outside saves. Escape cancels. **Retry save** resends the same draft.
- Save before using Back or reloading. Either can discard a draft without warning.
- Restart and reopen Kids from home. Sam should appear once.

The launcher takes a SQLite file, fake Account and loopback port, defaulting to `cells.sqlite colleen 4173`. **Run one host per file.** Stop Colleen’s host, run `npm start -- cells.sqlite matt` and reopen the Kids URL. Matt sees **Table unavailable**.

For MCP, stop the HTTP host and have your client launch the following command from the repository root. The silent flag keeps npm’s banner off the protocol stream.

```sh
npm --silent run mcp -- cells.sqlite colleen
```

Find the IDs with `list_organizations`, `list_databases` and `list_tables`, then call `open_table`. This demo stops at saving records. Sign-up, schema changes, editing saved records, sharing and publishing are outside [iteration 001](docs/iterations/001-first-private-table/design.md). See its [plan](docs/iterations/001-first-private-table/plan.md) and [executable examples](tests/features/private-table.feature).

For [verification](docs/verification.md), install Chromium once with `npx playwright install chromium` or set `CELLS_CHROMIUM_EXECUTABLE` to an existing executable’s absolute path. Run `npm run verify` for the full suite or `npm run test:browser` for the UI build, scenarios, draft recovery and browser-to-MCP restart. Browser tests use isolated loopback ports. Neither suite needs Docker.

### Publish the Rooms View on your laptop

Keep ports 4173 and 42600 free. Start Docker with Compose v2. On Apple Silicon, enable Linux amd64 emulation for Group Host. The first run downloads images and builds the local identity service, which can take several minutes.

```sh
npm run demo
```

Follow the printed link to **NCLT → 606 Arts Space → Rooms** as Matt, the administrator. Metal studio, Wood studio and Gallery start private. Choose **Publish**, review and confirm. At **Public · Published**, anyone on this machine can read and copy the Names of current and future Rooms.

Leave Cells running. In a second terminal in the same checkout, run the [independent reader](scripts/rooms-yaml.mjs).

```sh
npm run --silent demo:yaml
```

It reads Group Host without a grant and prints IDs and Names in ID order. Add **Pottery studio** in Cells, press Enter, wait for Published and rerun the reader. Expect a fourth Room and the same three original IDs.

- Run one launcher at a time. Protect the owner-only credentials in `~/.cells/cells-rooms-demo/`.
- Ctrl+C stops the UI. Docker services stay up. Run `npm run demo` to resume.
- After an interruption, retry the command. For build failures, check Docker’s access to npm, Docker Hub and GitHub Container Registry.
- If setup reports partial state, Docker lost data or a grant refresh was interrupted, stop the UI and run `npm run demo:reset`. **Reset deletes the demo network, records and credentials.** The next launch starts private.

See the [publication examples](tests/features/publish-rooms.feature), [live checks](docs/iterations/003-publish-the-rooms-view/reproduce.md), [004 design](docs/iterations/004-local-atproto/design.md) and [plan](docs/iterations/004-local-atproto/plan.md).

### Run the private AT Protocol storage experiment

The [emmett-atproto adapter](packages/emmett-atproto/README.md) stores private history in a Space. The [002 runbook](docs/iterations/002-emmett-atproto/reproduce.md) provisions a disposable local PDS and runs protocol checks, cold replay and four private Table scenarios.

## Background

The [December 2026 memo](docs/research/2026-12-17-desk-research/discovery-memo.md) draws on 34 public accounts and five studies. See the [persona review](docs/research/2026-12-17-desk-research/personas-and-evidence.md) for interview candidates, the [story library](docs/research/2026-12-17-desk-research/story-library.html) for examples and the [source data](docs/research/2026-12-17-desk-research/stories.csv) for caveats. The [founding vision](docs/archive/founding-vision.md) preserves the original positioning.

## Landing page

Change a fictional show date in the [hosted preview](https://impact-works.github.io/cells/) or save the [offline homepage](landing-page/preview.html) and [pricing page](landing-page/pricing.html) together. The [landing page guide](landing-page/README.md) covers development, tests, signups and the proposed messaging experiment.

## Licence

Cells uses the [MIT License](LICENSE). DM Sans uses the SIL Open Font License, bundled with the [demo UI](packages/ui/src/fonts/OFL.txt) and [landing page](landing-page/worker/OFL.txt).
