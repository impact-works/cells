# Run Cells locally

Use Node 24 and Docker Compose v2. On a Mac, start Docker Desktop first. The pinned Group Host runs as linux/amd64 and may require emulation on Apple silicon. Keep this local and use fictional data. Anyone with access to the local network services can read published records and open the development inbox.

From the repository root run

```sh
npm ci
docker compose up -d --wait
npm run seed
npm run dev
```

Skip the seed for an empty installation. Open [Cells](http://127.0.0.1:4175) using this exact origin for sessions, callbacks and shared links. Vite reloads UI edits. Restart the command after server edits. For the built UI, stop the server and run `npm run build` then `npm start`.

## Try the seeded installation

All four fictional accounts use `test` on a fresh installation. Existing PDS volumes keep their original passwords. If you have an older installation, rebuild the identity image with `docker compose up -d --build --wait` and use fresh volumes for the new seed. See [how to start fresh](#stop-restart-or-start-fresh) before discarding any data.

Sign in as `clara@example.test` with `test`. Open **Wildflower → Wildflower Ski Days → Hills**. **Kids** and **Bus stops** are private. Copy the Hills link and open it in a private window. Check that **Published by Wildflower** and the three hills appear without editing controls. Change Pine Ridge to Pine Summit as Clara. Wait for **Published**, then reload the public page. Try creating another Table and publishing it while empty.

The Default View takes the full Table name. Review the publisher, Name values including blanks, and what happens to future records and edits. Approval publishes the View to the Organization’s local public Repository. **Others can keep copies.** There is no unpublish control. A partial write may already be visible before Cells verifies it. If access is denied after approval, check the private status. Keep the installation data intact.

Sign out and choose **Continue with an existing AT Protocol account**. Enter `bryan.test` in Cells. On the local provider at `http://localhost:2583`, sign in with `test` and authorize Cells. Back in Cells, confirm Bryan’s account. Bryan starts with no Organizations. Try opening Clara’s private bookmark, then her public link.

For signup, open the [Mailpit inbox](http://127.0.0.1:8025) and find the pending System invitation to `nina-invite@example.test`. Join with email and choose a fictional password, or enter `nina.test` and use `test` on the provider. The invitation can be accepted once. Use separate fresh installations to try both paths.

## Start empty or connect an assistant

Keep `npm run dev` or `npm start` running. Cells serves the browser on port 4175 and Streamable HTTP MCP at `http://127.0.0.1:4176/mcp`. Both use the same installation. An anonymous MCP client can open `/mcp?public` for `read_public_view` alone.

On an empty installation choose **Continue with an existing AT Protocol account** and enter `admin.test`. Use `test` on the local provider and confirm the identity in Cells. The System operator gets an ordinary Account on first sign-in and can create an Organization. The operator role grants no access to other Organizations’ private Tables.

For the first System invitation, connect the assistant as the System operator. Ask it to call `create_system_invitation` with a fresh fictional email address and then `list_system_invitations`. Check for one Pending invitation with email status Sent and one message in [Mailpit](http://127.0.0.1:8025). Open the link in a separate browser profile. Enter credentials only in the browser.

### Choose a System operator

By default Cells looks up `admin.test` on the local PDS. Rebuild existing services with `docker compose up -d --build --wait` to add this identity. Existing accounts keep their data.

To use an external account as the operator, create `.local/.envrc` in your checkout and replace the example DID with the account’s verified DID.

```sh
export CELLS_SYSTEM_OPERATOR_DID=did:plc:example
```

The root `.envrc` loads this optional file with direnv. Run `direnv allow` in the repository root, then restart Cells from that shell. Without direnv, run `source .local/.envrc` first. Git and Docker ignore `.local/`, so each checkout needs its own copy.

Sign in with your handle from the login page. Only the configured DID gets operator rights. Skip seeding to start empty. For fictional sample data, stop Cells and run `env -u CELLS_SYSTEM_OPERATOR_DID npm run seed` to use the local operator for that command alone.

### Try Claude Desktop with fictional data

This is a manual interoperability check. The automated tests use the MCP SDK and intercept the callback. [Claude’s remote connector](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp) reaches Cells from Anthropic’s servers. Run the browser on the same machine as Cells.

1. Forward a temporary HTTPS origin to **127.0.0.1:4176 only**. Preserve the public Host header. Keep port 4175, Vite, the inbox, PDS and Group Host private. The tunnel can see bearer credentials and data. Use an isolated installation, a trusted tunnel and fictional Accounts.
2. Restart Cells with `CELLS_MCP_ORIGIN=https://your-tunnel.example` set to your actual origin without a trailing slash. Add a custom connector at that origin followed by `/mcp`. Set the OAuth client ID to `cells-claude` in advanced settings and leave the secret empty. Cells registers the exact callback `https://claude.ai/api/mcp/auth_callback`. Dynamic registration is disabled.
3. Connect in Claude. Check the client and the Account shown by Cells. Clara can use her email. The operator and Bryan can use their provider. Joining for the first time requires a System invitation except for the operator. The assistant can act with the Account’s current Permissions. Creating an Organization or publishing may still require fresh provider access.
4. With the seed, ask Clara’s assistant to change Pine Ridge to Pine Hill. Reopen Hills and check the public View. Connect as Bryan in another profile. Verify he can read the public View but cannot edit Hills or open Kids.
5. Open **Connected assistants** on Home and disconnect Claude before closing the tunnel. Unset `CELLS_MCP_ORIGIN` and restart Cells for local use.

Browser sign-out, closing a client and restarting Cells leave authorisation in place. A client can start a fresh MCP session using its credentials. Access tokens last up to 15 minutes. Refresh rotates the refresh token within 30 days of connecting. After expiry or disconnect, connect again. Changing the connector origin requires a fresh connection. You can still disconnect older entries on Home. Assistants can use `list_connections`, `disconnect_connection` and `sign_out` (disconnect this assistant).

## Existing AT Protocol accounts

Cells sends the handle to its provider for OAuth sign-in and consent. Enter the AT Protocol password on the provider’s page. Cells requests identity access at sign-in. Creating an Organization and first publishing a View prompt for their own provider permissions when you sign in with OAuth.

The same installation accepts email and password, local `.test` handles and public AT Protocol handles. To use Bluesky or another provider, choose **Continue with an existing AT Protocol account** and enter the full handle, including the domain (for example, `.bsky.social`). First-time users need a System invitation unless they are the configured operator.

Cells resolves `.test` handles only through the local provider at `http://localhost:2583` and the local DID directory on port 2585. Other handles use public discovery and HTTPS. The Group Host looks up missing PLC DID documents at `https://plc.directory`. PLC writes and operation logs stay local.

If you’re updating an existing installation, run `docker compose up -d --build --wait` to rebuild the identity service with public DID lookup for the Group Host. This keeps your existing volumes.

## Read a View from AT Protocol

Expand **AT Protocol** on the public page. Pass the Group Host origin and the complete View AT URI shown there to the [example reader](../../examples/view-yaml.mjs).

```sh
node examples/view-yaml.mjs http://127.0.0.1:42600 'at://<group-did>/social.cells.view/<key>'
```

Replace the placeholders with the actual values. This reads the [shared View record](../../lexicons/social.cells.view.json) anonymously, checks the schema at `com.atproto.lexicon.schema/<collection>` and prints every page of rows as YAML sorted by stable public ID. For Hills the Collection is normally `social.cells.wildflower.views.hills`. A different Hills gets a numeric suffix. The View key is the hex SHA-256 of its Collection name. Only the View name, publisher, row type, Names and public protocol information are shared. Private Database names and event history stay in the Group’s Space.

## Stop, restart or start fresh

Stop the host with Ctrl+C. Use `docker compose down` to stop supporting services. Start them again with `docker compose up -d --wait` before restarting Cells. The local PDS (2583), PLC directory, Group Host (42600) and Mailpit (8025) use persistent volumes. Port 2585 serves local DID documents over loopback. The private operator database and grants live under `~/.cells/development`. Protect them together with the volumes. A custom `CELLS_DATA_DIR` must be private to your user and outside the checkout.

Only one host or seed can use an installation at a time. Running `npm run seed` again preserves edits and invitations. If interrupted, check the reported step before deciding whether to start over. Startup never resets or seeds the installation.

**Destructive reset** — Stop Cells. To discard the default development installation and its service volumes, run `npm run reset`. Start Compose again and optionally seed. This also removes the local identities and inbox.

### Retire old demos once

Stop old launchers and remove their entries from MCP clients. Inspect `docker compose ls -a` and `docker volume ls`. If you want to discard the old fictional data, run only the matching lines below from a checkout with the old commit available. Each targets one retired project and removes its volumes.

```sh
git show 17130fe:demo/compose.yaml | docker compose -p cells-rooms-demo -f - down -v
git show 17130fe:demo/join.compose.yaml | docker compose -p cells-join -f - down -v
git show 17130fe:demo/organizations.compose.yaml | docker compose -p cells-organizations -f - down -v
```

Inspect and remove only the retired directories `~/.cells/cells-rooms-demo`, `~/.cells/cells-join-demo` and `~/.cells/organizations` that you recognise. The private Table launcher defaulted to `cells.sqlite` in its working directory. Include its matching SQLite sidecars if present. Keep any files you need. There is no migration.
