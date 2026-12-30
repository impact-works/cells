# 008 · Create an Organization locally

Clara created an Organization and reopened its empty Database on Linux. With Cells stopped, a second process read both from the same Group Host and identified the creator. Try the [Mac walkthrough](../../demos/organizations.md) or see the [approved design](design.md), [plan](plan.md) and [examples](../../../features/create-organization.feature).

## What ran on 29 December 2026, Vancouver time

The branch started from 007 at `9b5b671`. The launcher and live checks first ran at `a05c7a5`, with the extra assistant and two-tab checks added in the following change. Linux used Node 24.21.0, npm 11.19.0, the local Playwright Chromium executable, native Group Host 0.15.0 from the pinned image, the demo identity service and Mailpit 1.26.2. The checkout contained unrelated edits to agent instructions.

- `npm run verify -- scenarios` and `npm run verify -- browser` passed. All 32 scenarios ran through each of direct memory, file, MCP and browser. The [008 fixture](../../../packages/acceptance/support/organization-fixture.ts) substitutes providers. A concurrent UI rebuild briefly removed index.html during the Rooms test. Running the browser suite again without competing builds passed.
- `node --import tsx --test packages/acceptance/organization-live.test.ts` passed with native services. The [live test](../../../packages/acceptance/organization-live.test.ts) uses real Invitations, browser sessions, stdio MCP, a local PDS and the Group Host. It randomises names and IDs. An independent [reader](../../../packages/acceptance/support/organization-reader.ts) received its own read grant in a fresh home directory. It discovered the expected names, IDs, creator Account and verified DID. The host refused the attempted write with HTTP 403. Older history without the link returned only the Account ID. Anonymous reads of the profile, membership and Cells Space returned 401.
- In a separate native run, the test paused after closing Cells. We restarted the identity service, including the PDS and local directory, and the Group Host using the same data directories. Fresh sign-in, independent reading and reopening the same Database address passed. Mailpit stayed up. This run substituted the native restart for the container commands.
- The interrupted-setup tests keep incomplete work hidden and prevent duplicate Groups on retry. The live test also revokes the actual grant. Initially this made the whole list fail. Cells now treats the rejected grant as unavailable and omits that Organization. A repeated assistant creation returned the same ID.

## Could an old tab create something for the wrong Account?

An HTTP test first reproduced a stale form submitting successfully after a change of Account. Each tab now sends the ID it showed and the server checks it against the active session. The live test left Clara’s form open, switched to Bryan in another tab, submitted the old form and checked Bryan’s home after a reload. The submission failed and Bryan still had no Organizations. Clara’s Database address was unavailable to him. He could create his own Organization with the same name.

## Still to check

- Docker Compose 5.8.1 validated `demo/organizations.compose.yaml` with `config --quiet`. This host has no Docker engine. The [CI job](../../../.github/workflows/rooms.yml) runs `npm run test:organizations` with container recreation. The branch has not been published or run in CI. A Mac run is also outstanding.
- The existing-identity test uses `bryan.test`. The consent tests use a substitute provider and cover denial, identity changes, session loss and replay. A real Bluesky sign-in and approval for a local Group Host require an authorised trial. No public write is part of the Organization grant.
- This verifies reading the same Group on its existing host. It leaves moving the Group, recovering access and inviting Bryan into Clara’s Organization for later.
