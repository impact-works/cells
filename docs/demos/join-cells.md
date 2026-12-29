# Join Cells locally

Use an assistant to send a fictional Cells Invitation as Matt. The local Personal Data Server (PDS) starts with Matt’s and Bryan’s test identities. Mailpit captures Invitations in a local inbox.

**Use fictional data only.** Work on your laptop with Node.js 24 or later, npm and Docker with Compose v2. Keep local ports 2583, 8025 and 4175 free.

## Start the demo

Run these steps from the Cells checkout. The first run downloads dependencies and images.

```sh
npm ci
npm run demo:join
```

Setup builds the UI, waits for the local services and prints the MCP configuration. Copy the `cells-join` entry into your assistant’s MCP settings. The generated configuration uses absolute paths so the assistant can start it from any directory. Once the assistant connects, open [Cells](http://127.0.0.1:4175).

Start one MCP server for this SQLite file. Setup creates its directory under `~/.cells/cells-join-demo/`. The seeded DID in `CELLS_SYSTEM_ADMIN_DID` identifies Matt for the lifetime of these identity services.

| Fictional identity | Email | Handle | Demo password |
| --- | --- | --- | --- |
| Matt | `matt@example.test` | `matt.test` | `cells-demo-matt` |
| Bryan | `bryan@example.test` | `bryan.test` | `cells-demo-bryan` |

## Send the first Invitation

Ask your assistant to start System administrator sign-in. Open the prompt in the browser, sign in as Matt and approve the assistant connection. Enter the demo password in the browser.

Ask the assistant to invite `clara@example.test`. Check the Invitation is **Pending** and the email status is **Sent**. Open the [test inbox](http://127.0.0.1:8025) to see Clara’s message. Keep its personal link in the browser.

## Stop, resume and reset

Disconnect the MCP server to stop Cells. Leave the Compose services running to resume with the same identities and SQLite file. If readiness times out, check `docker compose -f demo/join.compose.yaml ps -a` and check that the local ports are free. The PDS and identity directory keep disposable state. If the identity container restarts, reset and capture the new DID before continuing.

**Reset deletes the local identities, inbox and join records.** Disconnect the MCP server, then run the following from the checkout.

```sh
docker compose -f demo/join.compose.yaml down &&
  (
    db="$HOME/.cells/cells-join-demo/join.sqlite"
    rm -f "$db" "$db-journal" "$db-shm" "$db-wal"
  )
```

Run the start steps again and update the MCP configuration with the new administrator DID.
