# Join Cells locally

Use your assistant to invite Clara and Bryan as Matt. Clara creates a new identity by email. Bryan brings an existing one. Each can sign out and return to the same Account with no Organizations.

Docker Compose runs the local Personal Data Server (PDS), identity directory and Mailpit inbox. Your assistant starts Cells on your laptop, serving the web app and the MCP tools together. All demo mail stays in Mailpit.

**Use fictional data only for the local walkthrough.** You need Node.js 24 or later, npm, Docker with Compose v2 or later, and a local assistant that can launch an MCP server over stdio. Keep local ports 2583, 8025 and 4175 free.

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

Ask the assistant to invite `clara@example.test`. Check the Invitation is **Pending** and the email status is **Sent**. Open the [test inbox](http://127.0.0.1:8025) to see Clara’s message. **Sent** means Mailpit accepted the message. Keep the personal link and passwords out of chat.

## Join by email as Clara

Open the link in Clara’s message and choose **Continue with email**. Check the invited address, enter a fictional password and choose **Join Cells**. Clara doesn’t need to choose a username. Check that **Signed in as** shows `clara@example.test` and note the Account ID on the empty home screen. Sign out and sign back in with that email address and password. Check that the email and Account ID match. The original Invitation now shows **Invitation unavailable**.

## Join with Bryan’s seeded account

Ask Matt’s assistant to invite `bryan@example.test`. Open Bryan’s link from the test inbox in a separate browser profile. Choose **Continue with an existing AT Protocol account** and use `bryan.test` and its demo password from the table. Check the handle and cancel. Reopen the same link, sign in and choose **Join Cells** at the review. Bryan starts with no Organizations. Sign out and use the existing-account option on the Cells sign-in page to return to the same Account.

Ask your assistant to list Invitations. Both should show **Accepted**. Matt’s assistant connection stays signed in as Matt throughout.

## Try replacing and revoking an Invitation

Invite `alex@example.test`. Ask the assistant to reissue that Invitation. The first link should now be unavailable. Ask it to revoke the Invitation and check the replacement link too. Only a pending Invitation can be revoked. Reissuing a pending or expired Invitation starts another seven days.

## Try the participant MCP tools

The demo supports one assistant connection at a time. Ask the assistant to sign out with `sign_out` before switching people. Start `sign_in` and sign in as Clara in her browser. Check that the approval shows Clara’s email. Approve the connection and ask for your Account ID. It should match Clara’s. The assistant can no longer list Invitations.

To join through the assistant instead, start `join` while signed out and use a fresh Invitation. Paste the personal link in the browser, then approve the connection after joining.

## Optional OAuth sign-in

Set `CELLS_JOIN_OAUTH=1` in the generated MCP server configuration’s `env` and reconnect. Use [Cells at 127.0.0.1](http://127.0.0.1:4175) in the same browser profile through the round trip. For Bryan, choose the existing-account option, then **Continue with Bluesky** or enter a handle and choose **Continue with handle**. The provider option replaces the seeded Bryan sign-in. Local email sign-in remains available. For Matt, set `CELLS_SYSTEM_ADMIN_DID` to the DID of the account he will verify, reconnect, start `sign_in` from the assistant and choose **Continue with an existing AT Protocol account** before approving the connection.

Enter any real credentials only on the provider’s page. Cells requests the `atproto` identity scope and keeps the Invitation in Cells. The provider must support the [AT Protocol loopback client](https://atproto.com/specs/oauth#localhost-client-development). Use a fresh Invitation when trying a different DID from the one already joined.

See [what we verified](../iterations/007-join-cells-locally/verification.md) before trying the optional provider flow.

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
