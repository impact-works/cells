# 007 · Join Cells locally · Verification

Matt invited Clara and Bryan through MCP. Clara joined by email and Bryan used his existing test identity. Each signed out and returned to the same Account with no Organizations. We exercised the local services directly on Linux. Docker startup on a laptop and real Bluesky sign-in remain unverified.

[Try the demo](../../demos/join-cells.md) · [Design](design.md) · [Plan](plan.md) · [Six examples](../../../features/join-cells.feature)

## Automated checks

A clean Git archive of `724e5eb6007aa216bd3777e8d5447e4f1a28f5aa` passed `npm run verify -- --archive 724e5eb6007aa216bd3777e8d5447e4f1a28f5aa` on Linux with Node 24.21.0 and Chromium 156.0.8078.4. The run excluded working-tree changes. The [verification runner](../../development/verification.md) reported exit 0.

- All 26 scenarios passed in each profile, including the six Joining Cells examples. The profiles tested the application in memory and on SQLite, MCP and Chromium. Each Given used the application directly. The examples used a fake clock, identity provider and inbox.
- All 104 unit tests and 32 browser tests passed. At seven days the original link expired. Reissue set a fresh seven-day deadline. A late result from the original email left the replacement’s status intact in SQLite.
- Clean installation, runner checks, lint, typecheck, UI build, landing page and root dependency audit passed. npm warned about deprecated `prebuild-install` and the install scripts for `esbuild` and `sqlite3`.

The first OAuth client pulled in a version of Zod affected by [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5). At `bde499d` we switched to `@atcute/oauth-node-client` and restored email sign-in for assistant connections in OAuth mode. The [host tests](../../../packages/host/tests/identity.test.ts) exercised the client against simulated provider responses. The final root audit reported zero vulnerabilities.

## Local walkthrough and exploration

On the same revision we built the UI, started the [local PDS and identity directory](../../../demo/join-identity.mjs) and Mailpit 1.26.2 natively, and connected an MCP SDK client to `npm --silent run join` with a disposable SQLite file and the seeded administrator DID. Playwright drove Chromium. We read the messages through Mailpit’s API. No email left the test inbox.

- Matt could list Invitations only after approving his connection. Mailpit received exactly two messages for the first two Invitations. Clara saw the proposed username before joining. A second browser with the same link open could no longer join after Clara accepted.
- Bryan cancelled at the handle review. His Invitation stayed pending. He reopened it, joined and later signed back in. His sign-out left Clara’s browser and Matt’s assistant connected.
- We paused at identity review while Matt reissued an Invitation, then repeated with revocation. Both stale confirmations failed. Opening the old links again showed **Invitation unavailable**.
- We started two reviews in two tabs of one browser profile, first as Matt and then as Bryan. The older tab could not confirm the newer identity. Cancelling the second review left the browser signed out. The first exploration script used Playwright’s single-page shortcut and stopped before opening the second tab. We reran the walkthrough with an explicit shared browser context.
- After Matt signed out of MCP, a participant joined through the same connection with `christopher@example.test`. The original username suggestion exceeded the PDS limit. The shorter suggestion from `a58ab5e` worked. The assistant saw the Account only after approval and could not list Invitations.

Reviewers and implementers checked the confirmation, username, handle, empty home and unavailable screens at desktop and 390px widths during delivery.

## What remains unverified

Docker Compose accepted the [configuration](../../../demo/join.compose.yaml) on macOS. We did not run Docker Engine, exercise port forwarding or verify the new administrator DID after a container restart. Reset the demo after restarting the identity container. The optional external OAuth journey still needs a manual check with a real provider.

An interrupted signup can leave an identity on the PDS without a Cells Account. The demo stops on uncertainty and provides no automatic repair. This iteration covers local Accounts only. Organization membership, private Spaces and hosted deployment are separate work.
