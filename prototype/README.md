# Cells • social data

Local experiment in maintaining the room register at a shared arts centre. All names, areas and allocations are illustrative. No accounts, package installs or API keys required. Use Node 22+ on a filesystem supporting hard links. From the unpacked `Cells-Handover` directory, run the following commands.

    cd prototype
    node --test
    node server.js

Visit [the room register](http://127.0.0.1:6060). Click a name or area and press Enter to save. Open Edit next to room 304. Give Clay Club 26% to see the 101% rejection. Set it to 25% and inspect Change history. A zero share releases that allocation. Try adding a field called accessNotes. Refresh to see edits made in another client, including MCP. A stale edit requires a refresh and retry. Stop the server with Ctrl+C. Changes persist in `prototype/space/` unless you set `CELLS_DIR`.

## Change a rule and test it

1. On a fresh demo, open Model. The Command and Event tabs let you edit each definition’s name, properties and description. Rename Set share to Assign studio. Add a Text property with key approvalNote. The matching event property is created automatically. Change its display name independently in Event.
2. Change Maximum total from 100 to 90. Run examples. The first example fails because 75% plus 25% now exceeds the cap. The live register is still unchanged.
3. If this is the intended policy, set that example’s Then to Rejected. Add a boundary case with 75 already allocated, 15 requested, and the event expected. Run examples and apply the passing model.
4. Open room 304. The command name and new input appear immediately. Clay Club requesting 25% now fails. Enter 15% and an approval note. The accepted event and note appear in history.

All example runs use an isolated hypothetical room and the same allocation function as live commands. Each example describes a new organisation joining an existing allocation. Lowering a cap keeps older allocations intact and allows reductions. Configuration covers one built-in command, event and rule template. The cap affects behaviour. Descriptions are documentation. Existing identifiers, property order and types stay fixed. Optional Text and Integer inputs pass through to events and appear in history. Only room fields are projected as grid columns. No arbitrary code, new action types or custom rule expressions. Drafts are in memory until applied. Returning to Rooms discards unapplied changes.

## External MCP client

Register the following stdio server, replacing the absolute path. Launch Node directly so stdout stays JSON-RPC only.

    {
      "mcpServers": {
        "cells": {
          "command": "node",
          "args": ["/absolute/path/to/Cells-Handover/prototype/mcp.js"]
        }
      }
    }

Ask your client to call describe_model, then query. Use the returned revision on each write. Example arguments for add_field on a fresh workspace are {"revision":1,"field":"accessNotes"}. Follow with edit_room using {"revision":2,"room":"304","field":"accessNotes","value":"Door B"}. set_share takes revision, room, organisation and percent. Rooms and organisations are seeded at creation. See the model editor walkthrough for the other MCP tools.

Use describe_model to retrieve the complete model. Copy its model object into run_examples with your edits. Omitting model runs the current examples. Supply revision and model to apply_model. The server rejects stale revisions, changes to existing property keys and types, or failing scenarios. Supply new optional properties in the extra object on set_share, e.g. {"approvalNote":"Trial"}. Optional event fields are kept in history.

## What travels when a workspace moves?

From the unpacked `Cells-Handover` directory, run `node --test prototype/workspace-move.test.js` to run just the move check. The full suite above includes it. This test uses three temporary copies of the same JavaScript runtime on one machine. It leaves your demo workspace untouched.

The test renames **Set share** to **Assign studio**, adds an `accessNotes` column, enters **Door B** for room 304 and lowers the cap to 90%. It copies only the numbered JSON event files to a clean installation. It checks that the complete register, model and event history match on replay. All five examples pass in both installations. In room 304, which starts at 75%, both accept a new 15% share and reject changing it to 16%. Rejection leaves the history unchanged. The third installation keeps the original 100% cap and accepts 91%.

This demonstrates local recovery of a configured rule with the same software version. The records carry the cap and examples. The logic that enforces the cap lives in `model.js`. The check does not establish compatibility with other versions or apps, transfer of arbitrary code, production hosting, permissions or migration between AT Protocol servers.

## Rebuild and ATProto boundary

Both clients run the same command handlers. Every write appends a sequenced event with a model version. The opening record includes all fixtures. The projection is rebuilt from records on every read. Stop clients and copy the space/ directory into a clean copy of this project to replay. Set CELLS_DIR to the same absolute directory for both processes to use an alternate data path. A new empty directory creates a fresh demo.

The adapter in space.js emulates one organisation's repository in a single Space. It uses local JSON envelopes with a fictional authority, padded sequence keys and ATProto-shaped records. lexicons/ contains proposed workspace and event schemas. Model evolution is represented by FieldAdded and ModelChanged records. Domain rules are implemented in JS. The envelope is local transport metadata. It is not a signed repository export. The filesystem provides a no-overwrite append using atomic links. All writers must share the same filesystem. A global revision rejects even unrelated concurrent edits.

This is an offline prototype. No live PDS, OAuth, Space sync, membership checks, signatures or network Lexicon validation are wired in. The writer labels are client types, not authenticated identities. Only use synthetic data on a trusted local machine. Replay trusts the local files. It checks event sequencing, model revision and declared authority, but cannot detect deletion at the tail or forged content. Back up the records independently.

A live adapter would need to authenticate an organisation-controlled writer, create or join a Space, list all event pages from the authoritative repo, sort and validate by sequence, and enforce expected revision on append with a single writer or tested conditional writes. Verify recovery and concurrent writes on a real PDS before relying on it.

References: https://atproto.com/guides/spaces-data and https://github.com/nclt-ca/606-arts-website
