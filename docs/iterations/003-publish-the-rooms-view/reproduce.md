# Reproduce the Group Host check

[Iteration 004](../004-local-atproto/design.md) runs the 003 checks against a local PDS, PLC directory and pinned Group Host 0.15.0. To try the interactive demo, follow the [laptop walkthrough](../../../README.md#publish-the-rooms-view-on-your-laptop). For the original Linux-only setup, see [the 003 runbook at 2d36715](https://github.com/impact-works/cells/blob/2d36715/docs/iterations/003-publish-the-rooms-view/reproduce.md).

## Automated checks

Use Node 24 and a running local Docker engine with Compose v2. On Apple Silicon the Group Host image needs Linux amd64 emulation. From the repository root, run

```sh
npm ci
npm run test:group-host
npx playwright install chromium
npm run test:demo
```

The live checks create disposable Compose projects separate from the interactive demo. Keep loopback ports 42601 (Group Host tests), 42602 and 4174 (browser journey) free. Run one copy of each suite at a time. The [Ubuntu job](../../../.github/workflows/rooms.yml) runs both.

Each Group Host test starts one disposable Group Host, creates fictional NCLT with Matt as its founder, and creates an unlisted private Space. The fixture uses the host's OAuth pushed request and member-approval endpoints. The scoped grant can read and create `test.nclt.event` records in the designated Space and create `com.atproto.lexicon.schema` and `test.nclt.room` records in the same group's public repository. The disposable identity vouches for Matt through service auth. The real Group Host applies the roles, checks the DPoP proofs and handles the writes.

The first test races two exact-version appends and verifies the winning event. A second process opens the same owner-only config, rotates the refresh token, appends another private event and publishes a second Room. The test checks that public records and the Lexicon can be read anonymously and that a write outside the grant fails.

The second test runs Cells over MCP stdio, confirms the form and stops Cells before the independent reader generates YAML for three Rooms. A fresh Cells process rotates the refresh token and reopens the completed View without changing the public repository commit. It then adds Pottery studio. The reader finds four Rooms once each and compares all three original IDs. Adding a Tenant leaves the public commit and YAML unchanged. The tests check anonymous access to the restricted Space, public collection names and the public CAR export. Each test tears down its own project.

The Playwright journey checks the actual launch link, the three private seed records, a conflicting launch, confirmation and two independent YAML reads with the same Cells process running. It verifies that adding Pottery studio preserves the published IDs. The app obtains its scoped grant via Matt’s local PDS and Group Host. The YAML process reads only the public connection details.
