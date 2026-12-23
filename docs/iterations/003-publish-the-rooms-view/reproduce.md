# Reproduce the Group Host check

Run the Group Host integration test on Linux x86-64 with Node.js 24+, `tar`, `readelf` and a C compiler. It uses the official Group Host 0.15.0 image, built at [538c4f5](https://github.com/bluesky-social/group-host/tree/538c4f5cf3e0977852679e29f6ca2b3e53e52b13). The fixture verifies the image layer digest before extracting the executable and then checks its version and revision through the health endpoint. The released binary listens on all interfaces by default. The fixture restricts its bind to loopback and checks the listener before provisioning. The fixture also binds its test identity and PLC directory to loopback and directs host discovery to local endpoints.

From the Cells checkout, run this in managed scratch.

```sh
sudo /usr/local/sbin/pa-scratch run -- bash -s -- "$PWD" <<'SH'
set -euo pipefail
mkdir cells
tar -C "$1" --exclude=.git --exclude=node_modules -cf - . | tar -x -C cells
cd cells
npm ci --no-audit --no-fund
npm run test:group-host
npm run typecheck
SH
```

Each test starts one disposable Group Host, creates fictional NCLT with Matt as its founder, and creates an unlisted private Space. The fixture uses the host's OAuth pushed request and member-approval endpoints. The scoped grant can read and create `test.nclt.event` records in the designated Space and create `com.atproto.lexicon.schema` and `test.nclt.room` records in the same group's public repository. The disposable identity vouches for Matt through service auth. The real Group Host applies the roles, checks the DPoP proofs and handles the writes.

The first test races two exact-version appends and verifies the winning event. A second process opens the same owner-only config, rotates the refresh token, appends another private event and publishes a second Room. The test checks that public records and the Lexicon can be read anonymously and that a write outside the grant fails.

The second test runs Cells over MCP stdio, confirms the form and stops Cells before the independent reader generates YAML for three Rooms. A fresh Cells process rotates the refresh token and reopens the completed View without changing the public repository commit. It then adds Pottery studio. The reader finds four Rooms once each and compares all three original IDs. Adding a Tenant leaves the public commit and YAML unchanged. The tests check anonymous access to the restricted Space, public collection names and the public CAR export. Scratch removes the fixture state and credentials when the job exits.

## Publish from the grid

Work inside one managed scratch job with the Cells copy and locked dependencies installed. Start the disposable fixture in the background and keep it running while Cells stops and starts.

```sh
npm run group-host:local -- ./nclt-fixture &
```

Wait for it to print the path to `group-host.json`. The fixture directory must be new. Use that owner-only file as the first argument to Cells. Seed the pre-bound Database, Rooms Table and three fictional records before opening the grid.

```sh
node --import tsx scripts/nclt-demo.ts ./nclt-fixture/group-host.json
npm run build
CELLS_STORAGE=group-host npm start -- ./nclt-fixture/group-host.json matt 4173
```

Open Cells on the loopback host at port 4173. Choose **NCLT → 606 Arts Space → Rooms**, choose **Publish**, review the disclosure and confirm. Wait for **Public · Published**. Stop Cells with **Ctrl+C** and leave the fixture running.

Run the independent reader with the three public arguments printed by the seed command, in order. Run the same command after the update and compare the entries by ID.

```sh
node scripts/rooms-yaml.mjs <Group-Host-origin> <NCLT-DID> test.nclt.room
```

Restart Cells with the same `npm start` command. In Rooms choose **Add record**, enter **Pottery studio** and press **Enter**. Wait for Published and run the reader again. Expect four Rooms once each. The first three retain their IDs. Try creating a Tenants Table and adding **Example Arts Society**. Run the reader again and check that its output is unchanged.

The MCP entry point uses the same configuration. Stop the grid host before configuring a client to run `CELLS_STORAGE=group-host npm --silent run mcp -- ./nclt-fixture/group-host.json matt`. Use `list_organizations`, `list_databases` and `list_tables` to discover the full path for `publish_view` and `get_publication_status`. Use a client that supports form elicitation to confirm. If the client directs you to the grid, stop the MCP host, open the grid host and review there.

Open the configuration from one Cells process at a time. Every successful refresh consumes the previous refresh token and replaces the config file, so keep that file while Cells is stopped. If the process is interrupted after the host consumes a refresh token and before the replacement file is saved, reprovision the disposable fixture. Keep credentials out of terminal output and evidence. The fixture handles the local member authorization and proof flow. [Group Host signing-in reference](https://github.com/bluesky-social/group-host/blob/538c4f5cf3e0977852679e29f6ca2b3e53e52b13/docs/design/signing-in.md)
