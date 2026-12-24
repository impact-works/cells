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

Each suite uses disposable Compose projects separate from the interactive demo. Run one copy of each at a time. Reserve loopback port 42601 for Group Host tests and 42602 and 4174 for Playwright. The [Ubuntu job](../../../.github/workflows/rooms.yml) runs both.

Each Group Host test provisions fictional NCLT, founder Matt and an unlisted private Space, then tears down its project. A disposable identity vouches for Matt through service auth. The fixture uses OAuth pushed requests and member approval. Group Host enforces roles, DPoP proofs and the grant.

- In the designated Space, read and create `test.nclt.event` records.
- In the group’s public repository, create `com.atproto.lexicon.schema` and `test.nclt.room` records. [Iteration 005](../005-edit-a-cell/design.md) adds update permission only for `test.nclt.room`.

## What passes

- **Group Host.** Two exact-version appends race. Verify the winner. A second process reopens the owner-only config, rotates the refresh token, appends privately and publishes a second Room. Anonymous readers see the Lexicon and records. A write outside the grant fails.
- **MCP.** Confirm publication over stdio and stop Cells. The independent reader returns three Rooms as YAML. Restart rotates the refresh token and reopens the View without changing the public commit. Adding Pottery studio yields four distinct Rooms with original IDs intact. Adding a Tenant leaves YAML and commit unchanged. Check denied anonymous private reads, public collection names and CAR export.
- **Playwright.** Open the launch link, check three private Rooms, reject a second launch and confirm publication. With Cells running, compare YAML before and after changing Metal studio to Metal workshop, then adding Pottery studio. Original IDs must survive. Cells uses Matt’s local PDS and Group Host grant. The reader gets only public connection details.
