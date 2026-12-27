# A private table

Create a ski roster as Clara, check that Matt can’t open it and edit a Name through the Model Context Protocol (MCP).

**Use fictional data only.** The demo uses simulated accounts and has no sign-in. Run only one host per SQLite file. Stop the [public view demo](public-view.md) first if it’s running. Both use port 4173 by default.

## Start Cells

Use Node.js 24 or later and npm. Run these commands from the repository root.

```sh
npm ci
npm run build
npm start
```

The launcher takes a SQLite file, a demo Account and a loopback port. The defaults are `cells.sqlite clara 4173`.

If you created a roster with a different Account, use its original Account ID in place of `clara` for both the browser and MCP.

## Create the roster

Open [Cells](http://127.0.0.1:4173) as Clara. Create **Wildflower → Wildflower Ski Days → Kids** (Organization → Database → Table).

**Save before using Back or reloading.** Either can discard a draft without warning.

Choose **Add record**. Cells saves a blank row immediately. Type **Sam** in **Name**, the only Field, and press Enter.

- Double-click a Name to edit it, or select the Cell and type to replace it. Enter, Tab or clicking away saves. Delete clears a selected Name.
- Escape discards typing. A new row stays in the Table even if its Name is blank.
- **Retry save** resends the same edit. Retrying an edit that already succeeded keeps any later correction.

## Check who can open Kids

Stop the host with Ctrl+C, run `npm start` again and reopen Kids from the home page. Sam should appear once. Copy the Kids URL.

Stop Clara’s host, run `npm start -- cells.sqlite matt` and reopen the Kids URL. Matt sees **Table unavailable**.

## Edit a Name through MCP

Stop Matt’s HTTP host. Have your MCP client launch this command from the repository root. The silent flag keeps npm’s banner off the protocol stream.

```sh
npm --silent run mcp -- cells.sqlite clara
```

1. Find the IDs with `list_organizations`, `list_databases` and `list_tables`, then call `open_table` to find the record and Field IDs.
2. Call `edit_cell` with `organizationId`, `databaseId`, `tableId`, `recordId`, `fieldId`, the new text (for example, **Sammy**) in `value` and a fresh UUID in `id`. Reuse that UUID only to retry the same edit.
3. Call `open_table` again. The same record should show the new Name.

See [Edit a Cell](../iterations/005-edit-a-cell/design.md) and the [private Table examples](../../features/private-table.feature).

## Test commands

For [verification](../development/verification.md), install Chromium once with `npx playwright install chromium` or set `CELLS_CHROMIUM_EXECUTABLE` to an existing executable’s absolute path.

- Run `npm run verify` for the full suite.
- Run `npm run test:browser` for the UI build, scenarios, draft recovery and browser-to-MCP restart.

Browser tests use isolated loopback ports. Neither suite needs Docker.

## Try private AT Protocol storage

This demo uses SQLite. In a separate experiment, the [emmett-atproto adapter](../../packages/emmett-atproto/README.md) stores private history in a Space. The [002 runbook](../iterations/002-emmett-atproto/reproduce.md) provisions a disposable local PDS and runs protocol checks, cold replay and the private Table scenarios.
