# 010 · Connect an assistant over HTTP

**Approved by Matt.** [Story map](../../story-map.yaml) · [Lexicon](../../lexicon.md) · [Current development setup](../../development/running.md)

Matt wants to use Claude Desktop with the same Cells application that Clara has open in her browser. Nobody should have to start a second copy of Cells, configure a local command or learn a second set of Permissions.

## First working example

Start Cells empty with Matt’s DID configured as System operator. Matt adds the Cells URL to Claude Desktop. In his browser he signs in to Cells using his existing AT Protocol account. He asks Claude to invite Clara. One System invitation appears as Pending, email status Sent, and one message arrives in Mailpit. Matt opens Cells himself and creates NCLT with the same Account. No one had to invite Matt.

## What changes

Today the [stdio host](../../../packages/host/src/join.ts) serves both interfaces for one assistant. A verified operator can issue invitations without an Account. [Account lookup](../../../packages/application/src/identity.ts) only finds people who accepted a System invitation. This leaves Matt unable to use the ordinary Account journey on an empty installation.

**Agreed direction.** The configured operator gets an ordinary Account on first successful sign-in. Use one connector. Each request has the person's current Permissions. No separate assistant roles, scope picker, second Cells approval or routine per-tool confirmations. Action-specific rules still apply.

**Approved slice.** Deliver operator and Organization access together. Start with the first invitation, then move the remaining tools onto the same Streamable HTTP endpoint at `/mcp`. Retire the stdio launch path once the shared examples pass. Shipping operator access alone would leave two ways of starting Cells and two sign-in paths to maintain.

## Rules and fictional examples

### The System operator can create an Account without a System invitation

- **First sign-in.** With no Accounts or invitations, Matt completes sign-in through either entry point. His Account has no Organizations. He creates NCLT, becomes its first administrator and finds the same NCLT from the other interface after restarting Cells. The invitation list contains no invitation for Matt.
- **Identity matters.** On an empty installation Bryan signs in successfully at his provider. Cells still requires a System invitation. A matching email or a handle once used by Matt cannot confer the role. Cancelling at identity review creates no Account.
- **Returning.** If the configured DID already belongs to an Account, reuse it. Two simultaneous first sign-ins must return the same Account ID. If the configured operator changes, the former operator keeps their Account and their own Organizations and loses the right to manage System invitations.

### Only a System operator can manage System invitations

Keep the [first invitation, expiry, reissue and revocation examples](../../../features/join-cells.feature). Start the first example with an empty installation and make Matt's first sign-in observable. Administration stays MCP-only.

Add the missing counterexample under the same rule. Clara administers Wildflower. When she tries to issue a System invitation to Nina, Cells refuses. Matt's list and the inbox are unchanged. Check reads and changes to existing invitations at the application boundary too.

### An assistant works with the connected Account’s Permissions

- Clara signs in with email and password. She asks Claude to change Pine Ridge to Pine Hill in Wildflower’s Hills Table. Her browser shows the saved Name on reopening. The public View updates under the existing publication rules.
- Bryan signs in with an existing AT Protocol account. He can read the published Hills View. Trying to edit the same Cell through either interface leaves Pine Hill unchanged. Neither Bryan nor Matt can open Wildflower’s private Kids Table, even with the exact IDs. Matt can open his own NCLT.
- Keep the [Organization](../../../features/create-organization.feature), [Table](../../../features/private-table.feature) and [publication](../../../features/publish-view.feature) examples. Publishing still needs a current preview and approval. Keep the browser fallback for clients without form support. An assistant cannot supply a person, role or Organization membership as proof.

### An assistant stays connected until explicitly disconnected or its authorisation expires

**Founder decision.** Browser sign-out, closing a client and restarting Cells leave the assistant’s authorisation intact. Cells still checks the Account’s current Permissions on every request.

- **Return.** Clara signs out of the browser. Claude can still open Kids after Cells restarts. If its access token has expired while the connection remains authorised, Claude can refresh it without asking Clara to sign in again.
- **Disconnect.** Clara signs back in, disconnects Claude in Cells and keeps working in the grid. The old connection’s next private request and token refresh both fail. Bryan’s connection still works. Restarting Cells cannot restore the disconnected connection.
- **Expiry.** Matt leaves his assistant connected. Once its authorisation expires, it can neither renew its access nor issue a System invitation. No invitation is recorded and no email goes out. Public Views remain readable anonymously.

Let each person see and disconnect their own connections in Cells even if the assistant is unavailable. Offer the same capability through MCP. An expired or revoked connection requires a new authorisation. Revocation cannot recall data already returned.

## How the boundaries fit

**Identity and Access.** Internal command `CreateAccount` → `AccountCreated` for the configured operator’s first completed sign-in. The application checks the verified DID against current installation configuration. No general registration tool. Record the Account ID and DID privately in the installation’s event store. Never manufacture a System invitation or persist the operator role as a permanent grant. Resolve existing Accounts from accepted invitations as well. Coordinate creation with invitation acceptance on the existing single host so only one Account wins for a DID. A repeat sign-in reuses that Account without another creation event. Do the lookup again after an uncertain save. Replay issues no credentials or email.

**Sharing, Data and Publishing.** Keep [one application](../../adrs/0001-share-one-application-package.md) for authorization. The [Organization’s private Space](../../adrs/0007-organization-event-storage.md) continues to hold its own history. There are no new assistant-specific domain commands for editing or publishing.

**Two sign-ins with different jobs.** Cells authenticates the person as today. Clara uses her email. Bryan and Matt use their provider. Cells then issues its own credentials to the assistant, bound to that Account, client and MCP endpoint. The assistant never gets the password, invitation secret, provider tokens or Group Host grants. Preserve joining from an assistant by taking the person into the browser to accept their personal invitation and resume connecting. Keep public reading available without a connection.

**Connection interaction.** Name the client and explain that it can act as the person in Cells before they continue. Combine the deliberate connection action with sign-in or identity review where possible. With an existing session, show “Connect Claude as clara@example.test” and allow cancellation. Opening an authorization URL alone grants nothing. No separate permission checklist. A provider may still need the person to authorize creating an Organization or publishing a View. If Cells needs fresh proof, resume that action in the browser for the same Account. For Clara, allow email reauthentication without revealing her generated handle. An assistant token alone cannot supply that proof.

## Engineering proposals to check early

- Use [MCP authorization](https://modelcontextprotocol.io/specification/latest/basic/authorization) with protected resource and issuer discovery, authorization code with PKCE, exact registered callbacks, one-use codes and resource-bound tokens. Start with a pre-registered Claude client and a controlled test client. Keep dynamic client registration out of this slice. Follow [client consent and request binding guidance](https://modelcontextprotocol.io/specification/latest/basic/security_best_practices). Validate each HTTP request independently of transport session IDs. Reject invalid credentials even on an established connection.
- Use maintained OAuth components. Persist the private connection state needed to refresh credentials and enforce expiry and revocation across restarts, separately from product events. Keep secrets out of diagnostics, event history and tool replies. Leave library choice, lifetimes and storage schema to the plan.
- [Claude Desktop connects from Anthropic’s cloud](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp). Prove a real connection early, including the return from the local provider. For a manual trial use an opt-in HTTPS tunnel to only the necessary connector and OAuth routes. Keep interactive sign-in on the developer’s machine. Verify the browser handoff works with the current loopback callbacks. Do not expose Vite, seed logins, Mailpit, the PDS, Group Host or a general development proxy. Use fictional data and leave normal startup local.

## Evidence and stopping point

- Extend the existing shared examples where their rule changes. Use [direct setup](../../../packages/acceptance/README.md) for Givens. Keep direct, SQLite, browser and MCP runs. Drive MCP behaviour through the running HTTP server. For MCP-only administration, exercise MCP from the browser profile as today. Test OAuth mechanics separately from domain examples.
- Cover cancellation, mismatched clients, wrong redirect or resource, reused codes, missing or expired credentials and revocation. Try two simultaneous clients and a browser Account switch during a pending connection. Verify a pending action cannot complete under the wrong Account. A disconnected client cannot regain access with old credentials.
- Run [full verification and the separate Compose service checks](../../development/verification.md). Replace the [live stdio journey](../../../packages/acceptance/organization-live.test.ts) with the equivalent HTTP journey. Use both an empty installation and the development seed. Explore what the person sees when connecting and disconnecting at desktop and phone widths.
- Demonstrate the first example and Clara’s edit, Bryan’s refusal and disconnect in Claude Desktop. Record actual client evidence separately from automated checks. Report any untested client, platform or provider explicitly.

Stop there. Defer production hosting, DNS, outbound email, permissions narrower than the person’s, Organization invitations, additional Field types and new destructive actions. No new System administration UI.
