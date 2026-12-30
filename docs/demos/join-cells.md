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

## Join with Bryan’s seeded account

Ask Matt’s assistant to invite `bryan@example.test`. Open Bryan’s link from the test inbox in a separate browser profile. Choose **Continue with an existing AT Protocol account** and use `bryan.test` and its demo password from the table. Check the handle and cancel. Reopen the same link, sign in and choose **Join Cells** at the review. Bryan starts with no Organizations. Sign out and use the existing-account option on the Cells sign-in page to return to the same Account.

Bryan can also ask a separate assistant connection to start `join` or `sign_in`. Follow the handoff in the browser. For `join`, paste the personal link there and approve the assistant connection after joining.

## Optional OAuth sign-in

Set `CELLS_JOIN_OAUTH=1` in the generated MCP server configuration’s `env` and reconnect. Use [Cells at 127.0.0.1](http://127.0.0.1:4175) in the same browser profile through the round trip. For Bryan, choose the existing-account option, then **Continue with Bluesky** or enter a handle and choose **Continue with handle**. For Matt, set `CELLS_SYSTEM_ADMIN_DID` to the DID of the account he will verify, start `sign_in` from the assistant, and approve the connection in the browser.

Enter any real credentials only on the provider’s page. Cells requests the `atproto` identity scope and keeps the Invitation in Cells. The provider must support the [AT Protocol loopback client](https://atproto.com/specs/oauth#localhost-client-development). Use a fresh Invitation when trying a different DID from the one already joined.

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
