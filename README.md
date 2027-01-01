# Cells · Social data

**Think Airtable for [AT Protocol](https://atproto.com/guides/overview).** An open-source spreadsheet where your data can have a life beyond the application you created it in.

Imagine a band publishing its tour dates. A fan builds a [gig guide](https://impact-works.github.io/cells/) that follows changes automatically. The band keeps its fees private. Neither needs to know what software the other uses.

We’re building Cells so you can

- **Share precisely.** Share a single cell or an entire database. Choose who can read and change what.
- **Build on each other’s work.** Combine live data from different organisations into something new.
- **Bring your own AI.** A built-in Model Context Protocol (MCP) server gives your assistant the same capabilities as the user interface, subject to the same rules.
- **Own your system.** Open protocols, open-source software and the freedom to choose your host.

## Try it

Use Node 24 and Docker Compose. **Use fictional data only.** From the repository root run

```sh
npm ci
docker compose up -d --wait
npm run seed
npm run dev
```

Open [Cells](http://127.0.0.1:4175) as `clara@example.test` with `test`. Go to **Wildflower → Wildflower Ski Days → Hills**. Copy the link and open it signed out. Edit a Name as Clara and reload the public page once the change is published.

Skip the seed to start empty. [Running Cells](docs/development/running.md) covers first invitations, connecting an assistant over HTTP, reading public records, restarting and resetting.

## Explore the project

- **Product** — [Vision and principles](docs/VISION.md).
- **Discovery** — [Provisional personas](docs/discovery/personas.md), [why someone might switch](docs/discovery/why-switch.md), [desk research](docs/discovery/personas.md#sources) and the [interview guide](docs/discovery/interview-guide.md).
- **Design** — The [story map](docs/story-map.yaml) shows which stories we’ve delivered and which are still open. The [lexicon](docs/lexicon.md) defines the terms and the [executable examples](features) show what works today.
- **Engineering** — [Package map](packages/README.md), [architecture](docs/adrs/README.md), [development](docs/development/README.md) and [testing](docs/development/verification.md).

## Licence

Cells uses the [MIT License](LICENSE). DM Sans uses the SIL Open Font License, bundled with the [UI](packages/ui/src/fonts/OFL.txt) and [landing page](landing-page/worker/OFL.txt).
