# Iteration 007 · Join Cells locally

**[Try the local demo](../../demos/join-cells.md)** · [Story map](../../story-map.yaml) · [Examples](../../../features/join-cells.feature) · [Build plan](plan.md) · [Verification](verification.md)

## What Matt can try on his Mac

1. Connect an assistant to the local Cells MCP server. Sign in as the configured System administrator in the browser. Ask the assistant to invite Clara and Bryan.
2. Open Clara’s invitation in the test inbox. Choose **Continue with email**, set a password and join. Clara sees her email address. Sign out and back in with email and password.
3. Open Bryan’s invitation in another browser profile. Choose an existing AT Protocol account. Check the returned handle, cancel, then try again and accept. Sign out and back in. Optionally repeat with a real Bluesky account.
4. Ask the assistant who joined. Each person returns to their own Account with no Organizations. Reissue an unused Invitation, then revoke it. Try both links.

Stop there. This covers **Create an Account** and the **007** cards. Organization invitations, Group Host permissions, linking identities and deploying `app.cells.social` come later.

## Rules

[Identity and Access](../../lexicon.md#identity-and-access) recognises an Account by one verified DID. A handle can change. An invitation email cannot sign Bryan in or link identities. [Sharing](../../lexicon.md#sharing) controls Organization access separately.

**Email signup.** Cells assigns an opaque personal handle when creating the identity. Generate it independently of the person’s name and email address. Clara never sees or chooses a handle when joining. Show her email when she returns and when she approves her assistant. Keep her DID and generated handle out of this journey. Bryan still reviews the identity his provider returns. Changing a handle is outside this iteration.

Matt can send the first Invitation before anyone has joined. He proves control of the identity matching `CELLS_SYSTEM_ADMIN_DID` and confirms the assistant connection in his browser. Use a seeded test identity locally. Matt can configure his DID when trying Bluesky. A missing match grants no authority. System administration is MCP-only. No admin screen or CLI.

**Invitation** is the only new aggregate. Each Invitation has its own private Emmett stream in Cells’ local SQLite file. `InvitationAccepted` records the stable Cells Account ID and verified DID. Cells derives the **Account** lookup from those events. Signing back in finds that same ID and starts a new session. Sessions live in memory and end when the process closes. The reference PDS handles passwords for Cells-hosted identities.

| Command | Event | Outcome |
| --- | --- | --- |
| `CreateInvitation` | `InvitationCreated` | Pending for seven days. Submit one personal link to the test inbox. |
| `ReissueInvitation` | `InvitationReissued` | Replace a pending or expired link and start a fresh seven days. |
| `RevokeInvitation` | `InvitationRevoked` | End a pending Invitation immediately. |
| `AcceptInvitation` | `InvitationAccepted` | Bind the confirmed DID to the Account. Only the current unexpired link works once. |

Opening the link or cancelling sign-in leaves it usable. Recheck the issue and expiry on confirmation, including after a trip to Bluesky. Use the stream version to settle competing changes to one Invitation. In the single local process, check and record one acceptance at a time so two Invitations cannot create Accounts for the same DID. Accepted and revoked are final. Calculate expiry at read and decision time.

Matt can list Invitations and inspect one. Show the current email attempt separately. **Sent** means the inbox accepted it. **Failed** means it refused. Report an error if the outcome is unknown. Matt can reissue. No automatic reminders, open tracking or click tracking.

## Implementation

**One local process.** The [current launchers](../../../packages/host/src/) pick one Account at startup. Leave those demos alone. In 007 the assistant launches a stdio MCP server that also starts the loopback web app. One process owns the store. Closing the client ends that run. Give each browser session and the MCP connection its own identity. Require explicit browser confirmation to sign in the assistant. Signing in in another tab cannot change its permissions.

**One application.** Apply the [same rules](../../adrs/0001-share-one-application-package.md) through both interfaces. The assistant can start a participant journey as well. The person opens their invitation and completes sensitive steps in the browser. Keep passwords, invitation links and provider tokens out of chat, events, logs and screenshots. Store only a verifier for each link. The link itself grants the chance to join, so warn recipients against forwarding it.

**Two local accounts.** Reuse the [demo dependencies](../../../demo/package.json) in a separate Compose project with a local PDS, identity directory and test inbox. Clara’s password goes only to the local Cells service and its PDS. Seed Bryan’s fictional existing identity. In the optional live mode **Continue with Bluesky** uses [loopback OAuth](https://atproto.com/specs/oauth#localhost-client-development) with [identity only](https://atproto.com/specs/oauth#identity-authentication). Keep the handle option for other providers. Never send invitation details to the provider. Keep live sign-in out of automated tests.

**Errors.** Use the accepted DID to find the Account on return. If signup is interrupted, a DID already joined, a write conflicts or the provider fails, show an error and stop. No automatic retry, repair or account linking. Never grant access on an uncertain result.

## How we know it works

Use the [same examples](../../../features/join-cells.feature) with fakes, real MCP and Playwright. All drivers set up `Given` steps directly through the application. For example, when Clara returns, create her Account directly and start signed out. Exercise sign-in and check the resulting Account through the selected interface. In a browser run, use MCP for administration only when the scenario exercises or observes it.

Check that two simultaneous sessions stay separate and that a replaced link fails even if sign-in was already underway. Demonstrate the local PDS and inbox separately. Record the optional Bluesky result independently. This experiment makes no claim about hosted operation or private Space access.
