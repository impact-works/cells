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

Sign out and choose **Continue with an existing AT Protocol account**. Use `bryan.test` with `test`. Bryan starts with no Organizations. Try opening Clara’s private bookmark, then her public link.

For signup, open the [Mailpit inbox](http://127.0.0.1:8025) and find the pending System invitation to `nina-invite@example.test`. Join with email and choose a fictional password, or use the existing identity `nina.test` with `test`. The invitation can be accepted once. Use separate fresh installations to try both paths.

## Start empty or connect an assistant

The supporting services provide the local identities for Matt, Bryan and Nina even without the optional seed. An empty installation has no System invitations or Organizations. To issue the first invitation, build the UI, stop any running Cells server and configure a stdio MCP client to launch `npm run --silent mcp` in the repository root. This single process also serves the browser. Keep it running while following the link.

Ask the assistant to call `sign_in`. Open the returned link. Enter `matt.test` and `test`, review the request and approve the connection. Call `create_system_invitation` with the recipient’s email, then `list_system_invitations`. Open the email in Mailpit. Use a fresh fictional email address for signup by email. The System operator role alone gives no access to private Tables. For Clara’s tools, connect as Clara. A disconnected assistant can call `read_public_view`.

The operator defaults to the DID resolved for matt.test on the local PDS. Set `CELLS_SYSTEM_OPERATOR_DID` to pin another operator on a separate installation. Seed expects the local operator. For an experimental external identity trial, set `CELLS_JOIN_OAUTH=1` for both Compose and the host. This enables external PLC lookup for unknown DIDs and replaces the local existing-identity form with provider consent. Use only a provider’s own page for real credentials. External consent remains unverified.

## Read a View from AT Protocol

Expand **AT Protocol** on the public page. Pass the Group Host origin and the complete View AT URI shown there to the [example reader](../../examples/view-yaml.mjs).

```sh
node examples/view-yaml.mjs http://127.0.0.1:42600 'at://<group-did>/social.cells.view/<key>'
```

Replace the placeholders with the actual values. This reads the [shared View record](../../lexicons/social.cells.view.json) anonymously, checks the schema at `com.atproto.lexicon.schema/<collection>` and prints every page of rows as YAML sorted by stable public ID. For Hills the Collection is normally `social.cells.wildflower.views.hills`. A different Hills gets a numeric suffix. The View key is the hex SHA-256 of its Collection name. Only the View name, publisher, row type, Names and public protocol information are shared. Private Database names and event history stay in the Group’s Space.

## Stop, restart or start fresh

Stop the host with Ctrl+C or disconnect the stdio client. Use `docker compose down` to stop supporting services. Start them again with `docker compose up -d --wait` before restarting Cells. The local PDS (2583), PLC directory (internal), Group Host (42600) and Mailpit (8025) use persistent volumes. The private operator database and grants live under `~/.cells/development`. Protect them together with the volumes. A custom `CELLS_DATA_DIR` must be private to your user and outside the checkout.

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
