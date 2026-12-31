# 008 · Create an Organization locally

In the Clara example on Linux, a fictional founder created an Organization and reopened its empty Database. With Cells stopped, a second process read both from the same Group Host and identified the creator. See the [Mac walkthrough](#mac-walkthrough), [approved design](design.md), [plan](plan.md) and [examples](../../../features/create-organization.feature).

## What ran on 29 December 2026, Vancouver time

The branch started from 007 at `9b5b671`. The launcher and live checks first ran at `a05c7a5`, with the extra assistant and two-tab checks added in the following change. Linux used Node 24.21.0, npm 11.19.0, the local Playwright Chromium executable, native Group Host 0.15.0 from the pinned image, the demo identity service and Mailpit 1.26.2. The checkout contained unrelated edits to agent instructions.

- `npm run verify -- scenarios` and `npm run verify -- browser` passed. All 32 scenarios ran through each of direct memory, file, MCP and browser. The [008 fixture](../../../packages/acceptance/support/organization-fixture.ts) substitutes providers. A concurrent UI rebuild briefly removed index.html during the Rooms test. Running the browser suite again without competing builds passed.
- `node --import tsx --test packages/acceptance/organization-live.test.ts` passed with native services. The [live test](../../../packages/acceptance/organization-live.test.ts) uses real Invitations, browser sessions, stdio MCP, a local PDS and the Group Host. It randomises names and IDs. An independent [reader](../../../packages/acceptance/support/organization-reader.ts) received its own read grant in a fresh home directory. It discovered the expected names, IDs, creator Account and verified DID. The host refused the attempted write with HTTP 403. Older history without the link returned only the Account ID. Anonymous reads of the profile, membership and Cells Space returned 401.
- In a separate native run, the test paused after closing Cells. We restarted the identity service, including the PDS and local directory, and the Group Host using the same data directories. Fresh sign-in, independent reading and reopening the same Database address passed. Mailpit stayed up. This run substituted the native restart for the container commands.
- The interrupted-setup tests keep incomplete work hidden and prevent duplicate Groups on retry. The live test also revokes the actual grant. Initially this made the whole list fail. Cells now treats the rejected grant as unavailable and omits that Organization. A repeated assistant creation returned the same ID.

## What changed after review?

At `297f830`, all nine focused tests passed, including both live tests. A separate rerun with the native restart passed both live tests again. The test harness changed only the Docker stop and start commands to wait for the native processes to stop and restart.

- A stale tab could submit Clara’s form after the browser switched to Bryan. Each tab now sends the Account ID it showed and the server checks it against the session. The live test also verified that Clara’s unfinished form and open Database disappeared from the old tabs. Bryan could not open Clara’s saved address. While both identically named Organizations were active, Clara’s assistant could open her Database and could not list Bryan’s Databases.
- The provider scope parser initially rejected the requested service permissions. It now recognises both operations on the advertised Group Host. A completed request can be retried without asking for consent again. Denial and identity changes still block creation.
- When one Group was unreachable, the list looked complete. Cells now flags partial results and keeps healthy Organizations available. A browser check also verified that sign-out remains available when the home query fails.
- In a separate manual check, we used `bryan.test` to provision a fresh Group and called `org.atgrp.internal.getGroup`. The founder saw one member, the admin and member roles and an invite-only policy. A second identity could not see the name or membership. An anonymous caller saw the Group DID and opaque handle. The exact member count and role check remains manual.

## Checking the source download

A fresh extraction of `83e27d5` passed the native restart check with a clean install of the demo identity service. In the regular suite, five MCP scenarios failed before the UI build. An existing build had hidden an unnecessary dependency in the [fixture](../../../packages/acceptance/support/organization-fixture.ts). The assistant needs the HTTP approval endpoints alone, so its fixture now supplies empty frontend assets. The browser still loads the real build. All six Organization scenarios then passed through MCP without any built UI.

We compared every source file to the Git archive of `250cb64` and ran `npm run verify -- --archive 250cb64456c999e18df79020d62f00ad3d8ec2e4` without a previous UI build. All checks passed, including 111 unit tests, 32 scenarios in each of the four profiles, 32 browser interaction tests, the landing page and the root audit. Only the MCP fixture changed between the last native restart and this run.

## Dependency checks

Adding the demo PDS permission parser to the Cells test dependencies brought in an older Zod. The [permission check](https://github.com/impact-works/cells/blob/17130fe8a11c283207c4c32895f3adb6edb7f7a2/demo/check-organization-scope.mjs) now runs with the parser that the demo PDS already installs. We ran it directly in a clean install of the identity image’s Node dependencies. It rejected the incorrectly escaped service address and accepted the actual scope. The Cells unit test checks the exact request independently.

We audited the operator app and the separate demo service with `npm audit --json`. The root install reported zero findings. The demo lockfiles at `9b5b671` and `83e27d5` both reported 49 affected packages, with the same paths, severities and advisory IDs. npm classified one as critical, 46 high and two moderate. These counts include dependent packages. We have not established exploitability. Keep the demo local and use fictional data.

## Docker Compose on 30 December 2026

Both jobs in the [GitHub Actions run for `42f6ccc`](https://github.com/impact-works/cells/actions/runs/52767393932) passed on Ubuntu 24.04. The [Organizations job](https://github.com/impact-works/cells/actions/runs/52767393932/job/163323166911) ran `npm run test:organizations`. After Clara created the Database, the test stopped Cells and recreated the containers with their existing volumes. A fresh reader identified the Database and its creator with a separate read-only grant. The Group Host refused a write. Clara signed back in and opened the original Database address.

## Mac walkthrough

On 30 December 2026, Vancouver time, the founder followed the [008 instructions](https://github.com/impact-works/cells/blob/17130fe8a11c283207c4c32895f3adb6edb7f7a2/docs/demos/organizations.md) on a Mac after pulling main. The exact checkout revision was not recorded.

- Clara joined by email, reached an empty home and created Wildflower. We did not save the Database address before restarting, so we could not verify that it stayed the same.
- Bryan signed in with the local test identity. Opening the earlier Database link from browser history showed **Database unavailable**. He created his own Wildflower and saw **No Databases yet**.
- With the Cells app stopped, a script used the installation’s existing grants to read three private Spaces from the Group Host. The decoded events showed two Wildflowers with distinct Group DIDs and Organization IDs. The Account that created the Wildflower containing **Ski Days** also created **NCLT**. The events alone do not tell us the person’s name. The [Ubuntu check](#docker-compose-on-30-december-2026) used a separate read grant.

## What followed in 009

- The [development seed](../../development/running.md#try-the-seeded-installation) gives Clara a populated Wildflower, Bryan an empty home and Nina a pending System invitation. Matt can issue System invitations as System operator.
- Each Group DID identifies a separate Organization, so each can use the same Space key `cells`. [009](../009-one-cells-application/design.md#one-host-and-one-command-path) uses `social.cells.private` for the Space type and `social.cells.event` for the event Collection.
- The [009 restart check](../009-one-cells-application/verification.md#automated-evidence) confirmed on Ubuntu that Clara could reopen the original Database address and Bryan could not. The [Mac check](../009-one-cells-application/verification.md#mac-walkthrough-and-limits) remains open.
- Finding Ski Days took a Terminal script. The [story map](../../story-map.yaml) now proposes letting an Organization administrator inspect the raw records and Permissions in Cells. Identifying a second author from private history is deferred until an Organization can have multiple administrators.

## Still to check

- On the Mac, bookmark the Database as Clara. After restarting, open that bookmark first as Clara and then as Bryan. This checks that the link works before testing whether Cells refuses Bryan access.
- The existing-identity test uses `bryan.test`. The consent tests use a substitute provider and cover denial, identity changes, session loss and replay. A real Bluesky sign-in and approval for a local Group Host require an authorised trial. No public write is part of the Organization grant.
- This verifies reading the same Group on its existing host. It leaves moving the Group, recovering access and inviting Bryan into Clara’s Organization for later.
