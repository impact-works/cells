# 007 · Join Cells locally · Verification

Matt invited Clara and Bryan through MCP. Clara joined by email and Bryan used his existing test identity. Each signed out and returned to the same Account with no Organizations. We exercised the local services directly on Linux. Docker startup on a laptop and real Bluesky sign-in remain unverified.

[Try the demo](../../demos/join-cells.md) · [Design](design.md) · [Plan](plan.md) · [Six examples](../../../features/join-cells.feature)

## Automated checks · 29 December 2026

A clean Git archive of `9194fe9291a94a41770d060f036ec8defca51845` passed [full verification](../../development/verification.md) on Linux with Node 24.21.0 and Chromium 156.0.8078.4. We also repeated the local walkthrough below on that revision.

After the refactor at `3eab07e`, all checks except the root audit passed. Updating [tar](https://github.com/advisories/GHSA-q375-c72j-q2hj) and [minimatch](https://github.com/advisories/GHSA-p9q2-3w37-w9wr) cleared the audit. The full rerun exited 0.

- All 26 scenarios passed in each profile, including the six Joining Cells examples. The profiles tested the application in memory and on SQLite, MCP and Chromium. Each Given used the application directly. The examples used a fake clock, identity provider and inbox.
- All 104 unit tests and 32 browser tests passed. At seven days the original link expired. Reissue set a fresh seven-day deadline. A late result from the original email left the replacement’s status intact in SQLite.
- Clean installation, runner checks, lint, typecheck, UI build, landing page and root dependency audit passed. npm warned about deprecated `prebuild-install` and the install scripts for `esbuild` and `sqlite3`.

The first OAuth client pulled in a version of Zod affected by [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5). At `bde499d` we switched to `@atcute/oauth-node-client` and restored email sign-in for assistant connections in OAuth mode. The [host tests](../../../packages/host/tests/identity.test.ts) exercised the client against simulated provider responses. The final root audit reported zero vulnerabilities.

## Local walkthrough after the signup change · 29 December 2026

At `7054603` (the same code as `f181367`) we built the UI, started the [local PDS and identity directory](../../../demo/join-identity.mjs) and Mailpit 1.26.2 natively, and connected an MCP SDK client to `npm --silent run join` with a disposable SQLite file and the seeded administrator DID. Playwright drove Chromium. We read the messages through Mailpit’s API. No email left the test inbox.

- Matt could list Invitations only after approving his connection. Mailpit received exactly two messages for the first two Invitations. A second browser with the same link open could no longer join after Clara accepted.
- Clara saw her invited email, entered a password and joined. Her home screen and assistant approval showed her email. After sign-out she returned to the same Account. We signed in directly against the local PDS to check the DID was unchanged and confirmed that the local PLC document listed the same opaque handle as the PDS. Neither appeared in Clara’s email screens or her assistant’s Account response.
- Bryan cancelled at the handle review. His Invitation stayed pending. He reopened it, joined and later signed back in. His sign-out left Clara’s browser and Matt’s assistant connected.
- We paused at identity review while Matt reissued an Invitation, then repeated with revocation. Both stale confirmations failed. Opening the old links again showed **Invitation unavailable**.
- We started two reviews in two tabs of one browser profile, first as Matt and then as Bryan. The older tab could not confirm the newer identity. Cancelling the second review left the browser signed out. The first exploration script used Playwright’s single-page shortcut and stopped before opening the second tab. We reran the walkthrough with an explicit shared browser context.
- After Matt signed out of MCP, a participant joined through the same connection with `christopher@example.test`. The PDS accepted a second, distinct opaque handle. The assistant could read this person’s Account only after explicit approval and could not list Invitations. After signing out of that connection, Clara approved her own assistant sign-in and saw her original Account ID.

We inspected email signup, return, assistant approval, provider review and empty home screens at desktop and 390px widths. The revised browser examples exercise the participant handoff alongside signup and return.

### Earlier observations · 29 December 2026

At `724e5eb` the original walkthrough showed Clara a proposed public username derived from her email. An earlier suggestion for the long address exceeded the PDS limit. Shortening it in `a58ab5e` worked. The [revised rule](design.md#rules) supersedes both versions. Before the change the focused checks reproduced the email-derived handle and the inclusion of the DID in browser and assistant replies. At `7054603`, Cells generates an independent random label only when it provisions the identity. No existing identity was renamed.

## What remains unverified

Docker Compose accepted the [configuration](../../../demo/join.compose.yaml) on macOS. We did not run Docker Engine, exercise port forwarding or verify the new administrator DID after a container restart. Reset the demo after restarting the identity container. The optional external OAuth journey still needs a manual check with a real provider.

An interrupted signup can leave an identity on the PDS without a Cells Account. The demo stops on uncertainty and provides no automatic repair. This iteration covers local Accounts only. Organization membership, private Spaces and hosted deployment are separate work.
