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

The test starts one disposable Group Host, creates fictional NCLT with Matt as its founder, and creates an unlisted private Space. It uses the host's OAuth pushed request and member-approval endpoints. The scoped grant can read and create `test.nclt.event` records in the designated Space and create `com.atproto.lexicon.schema` and `test.nclt.room` records in the same group's public repository. The disposable identity vouches for Matt through service auth. The real Group Host applies the roles, checks the DPoP proofs and handles the writes.

The test races two exact-version appends and recovers the winner. A second process opens the same owner-only config, rotates the refresh token, appends another private event and publishes a second Room. Anonymous reads confirm the Lexicon and both Room records. The public repo collection list and CAR export check the private collection and marker stay private. Scratch removes the fixture state and credentials when the job exits.

## Keep the fixture running while Cells restarts

Inside a managed scratch job with the Cells copy and its locked dependencies installed, run `npm run group-host:local -- ./nclt-fixture`. The directory must be new. The command prints the absolute path to `group-host.json` after provisioning and keeps the Group Host running until it receives a stop signal.

Give that path to `openGroupHost` from `@cells/local`. Pass its `atproto` options to `openAtprotoEventStore` and use `publicFetch` for authorized public records. Use ordinary anonymous `fetch` for public reads. The Cells process may stop and reopen the same config while the fixture stays up. Open the config from one Cells process at a time. Keep it outside any disposable Cells checkpoint directory and do not restore older copies. Every successful refresh consumes the previous refresh token and replaces the config file. If the process is interrupted after the host consumes a refresh token and before the replacement file is saved, reprovision the disposable fixture.

The fixture's directory and credential file are owner-only. Leave them in scratch and keep the file contents out of terminal output and evidence. For the approval and proof flow, see the [Group Host signing-in reference](https://github.com/bluesky-social/group-host/blob/538c4f5cf3e0977852679e29f6ca2b3e53e52b13/docs/design/signing-in.md).
