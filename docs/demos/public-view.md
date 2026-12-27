# A public view

Publish the Rooms View on your laptop. Change a Room’s Name in Cells and read the update directly from Group Host using AT Protocol.

**Use fictional data only.** Once you publish, anyone who can reach the local demo can read and copy current and future Room Names.

## Start the demo

- Use Node.js 24 or later and npm. Stop the [private table demo](private-table.md) if it’s running. Keep ports 4173 and 42600 free.
- Start Docker with Compose v2. On Apple Silicon, enable Linux amd64 emulation for Group Host. The first run downloads images and builds the local identity service, which can take several minutes.
- Run one Cells host at a time for NCLT. Stop the web host before starting a Model Context Protocol (MCP) server with the same grant. Protect the owner-only credentials in `~/.cells/cells-rooms-demo/`.
- A demo created before iteration 005 has permission to create public Rooms only. To try public edits, [start fresh](#reset-the-demo).

Run these commands from the repository root.

```sh
npm ci
npm run demo
```

Follow the printed link to **NCLT → 606 Arts Space → Rooms** as Matt, the administrator. In a fresh demo, Metal studio, Wood studio and Gallery start private.

## Publish Rooms

**Approval covers future Names.** If another tab publishes Rooms while you’re typing or your save is in transit, your edit still saves and becomes public. This can happen before the toolbar updates, even if it still says **Private** or reports a failed status check. The same rule applies to MCP edits.

Adding a Room can publish its blank Name before you type. Clearing a Name keeps the Room and its public ID. The reader shows `name: ""`.

Choose **Publish**, review the summary and choose **Publish** again to confirm. Wait for **Public · Published**.

## Read the update outside Cells

Leave Cells running. In a second terminal in the same checkout, run the [independent reader](../../scripts/rooms-yaml.mjs) from the repository root.

```sh
npm run --silent demo:yaml
```

The reader connects to Group Host without a grant and prints IDs and Names in ID order.

Double-click **Metal studio** in Cells, change it to **Metal workshop** and press Enter. Once the update reaches **Published**, rerun the reader. The same three IDs should appear. Only the Name for Metal studio changes.

## Stop and resume

Ctrl+C stops the UI. Docker services stay up. Run `npm run demo` to resume.

After an interruption, retry the command. For build failures, check Docker’s access to npm, Docker Hub and GitHub Container Registry.

## Reset the demo

**Reset deletes the demo network, records and credentials.** Keep any data you need first.

If setup reports partial state, Docker lost data, a grant refresh was interrupted or you need a fresh demo, stop the UI and run `npm run demo:reset` from the repository root. The next `npm run demo` starts private.

See the [publication examples](../../features/publish-view.feature), [live checks](../iterations/003-publish-the-rooms-view/reproduce.md), [004 design](../iterations/004-local-atproto/design.md) and [plan](../iterations/004-local-atproto/plan.md).
