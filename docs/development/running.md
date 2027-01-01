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

The supporting services provide the local identities for Matt, Bryan and Nina even without the optional seed. An empty installation has no System invitations or Organizations. To issue the first invitation, build the UI, stop any running Cells server and configure a stdio MCP client to launch `npm run --silent mcp` in the repository root. This single process also serves the browser. Keep it running while following the link.

Ask the assistant to call `sign_in`. Open the returned link and choose **Continue with an existing AT Protocol account**. Enter `matt.test`, then sign in with `test` and authorize Cells on the provider. Back in Cells, review Matt’s identity and approve the connection. Call `create_system_invitation` with the recipient’s email, then `list_system_invitations`. Open the email in Mailpit. Use a fresh fictional email address for signup by email. The System operator role alone gives no access to private Tables. For Clara’s tools, connect with her Cells email and password. A disconnected assistant can call `read_public_view`.

The operator defaults to the DID resolved for `matt.test` on the local PDS. Set `CELLS_SYSTEM_OPERATOR_DID` to pin another operator on a separate installation. Seed expects the local operator.

## Existing AT Protocol accounts

Cells sends the handle to its provider for OAuth sign-in and consent. Enter the AT Protocol password on the provider’s page. Cells requests identity access at sign-in. Creating an Organization and first publishing a View prompt for their own provider permissions when you sign in with OAuth.

Local `.test` handles work by default. If you’re updating an existing installation, use `docker compose up -d --build --wait` to add the loopback DID lookup on port 2585. This uses your existing volumes. Keep opening Cells at `http://127.0.0.1:4175`. The local provider advertises `http://localhost:2583` as its issuer.

To try a Bluesky or other external handle, set `CELLS_JOIN_OAUTH=1` for both Compose and the Cells process, including the stdio MCP process if it serves the browser. This enables external handle resolution and allows the Group Host to look up external PLC DIDs. Enter the account’s full handle, for example one ending in `.bsky.social`. Local `.test` handles still use the local provider and local DID lookup. Use fictional accounts for trials.

## Read a View from AT Protocol

Expand **AT Protocol** on the public page. Pass the Group Host origin and the complete View AT URI shown there to the [example reader](../../examples/view-yaml.mjs).

```sh
node examples/view-yaml.mjs http://127.0.0.1:42600 'at://<group-did>/social.cells.view/<key>'
```

Replace the placeholders with the actual values. This reads the [shared View record](../../lexicons/social.cells.view.json) anonymously, checks the schema at `com.atproto.lexicon.schema/<collection>` and prints every page of rows as YAML sorted by stable public ID. For Hills the Collection is normally `social.cells.wildflower.views.hills`. A different Hills gets a numeric suffix. The View key is the hex SHA-256 of its Collection name. Only the View name, publisher, row type, Names and public protocol information are shared. Private Database names and event history stay in the Group’s Space.

## Stop, restart or start fresh

Stop the host with Ctrl+C or disconnect the stdio client. Use `docker compose down` to stop supporting services. Start them again with `docker compose up -d --wait` before restarting Cells. The local PDS (2583), PLC directory, Group Host (42600) and Mailpit (8025) use persistent volumes. Port 2585 serves local DID documents over loopback. The private operator database and grants live under `~/.cells/development`. Protect them together with the volumes. A custom `CELLS_DATA_DIR` must be private to your user and outside the checkout.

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
