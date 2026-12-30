# Create an Organization locally

Try the [008 example](../iterations/008-create-an-organization-locally/design.md). Clara creates Wildflower and its first empty Database. Bryan can create his own Organization with the same name. Joining someone else’s Organization comes later.

## Start on a Mac

Use Node.js 24, npm and Docker Desktop with Compose v2 or later. Start Docker Desktop. The pinned Group Host runs as Linux AMD64, so Apple silicon needs x86 emulation. Stop any overlapping demo first. Cells uses local ports 4175, 8025, 2583 and 42600. This demo keeps its own state, separate from 007.

**Use only fictional data and a throwaway password.** The demo identity service has [known dependency warnings](../iterations/008-create-an-organization-locally/verification.md#dependency-checks). Keep the demo on your machine. Anyone who can reach the test inbox can open outstanding Invitations.

From the project root run

```sh
npm ci
npm run organizations
```

The first run builds the app and downloads the service images. Leave the terminal running. The launcher sends two Invitations to [Mailpit on your Mac](http://127.0.0.1:8025). For a returning Account, go straight to [Cells on your Mac](http://127.0.0.1:4175).

## What does the first run create?

The [local identity service](../../demo/organization-identity.mjs) creates `matt.test` for the System administrator and `bryan.test` for someone who already has an identity. The [launcher](../../scripts/organizations.mjs) uses the administrator’s authority to invite Clara and Bryan through Cells. Each gets an Invitation in the test inbox.

Clara creates her identity when she joins by email. She starts with an empty home so you can create Wildflower and its Database yourself. Restarting preserves them. The [Rooms example](public-view.md) has its own sample records and runs separately.

## Create Wildflower as Clara

1. Open the newest Invitation to `clara@example.test`. Follow its link, choose **Continue with email**, choose a fictional password and select **Join Cells**.
2. From **No Organizations yet**, choose **Create Organization**. Enter **Wildflower**. Cells assigns an opaque handle in the background. Look for **No Databases yet**.
3. Choose **Create Database**, enter **Wildflower Ski Days** and open it. **No Tables yet** is the end of this iteration. Save the address to compare after a restart.
4. Select the Cells icon to return home and sign out. Press Ctrl+C in the terminal, then run `npm run organizations -- stop` to stop the services too. Run `npm run organizations` again. Sign in with Clara’s email and password. Open the Database again and compare its address.

If setup fails, retry in the same dialog. Cells keeps the original request ID. If the host might already have created a Group and Cells cannot verify the result, the Organization stays hidden. Cancelling and starting again makes a new request. Repairing an incomplete setup and replacing a revoked grant are outside this walkthrough.

## Try a different founder

Sign out. Open the Invitation to `bryan@example.test`. Choose **Continue with an existing AT Protocol account**. Enter the local test handle `bryan.test` and demo password `cells-demo-bryan`. Review the identity and choose **Join Cells**. Clara’s saved Database address should be unavailable. Bryan can create his own **Wildflower**.

Real Bluesky consent is unverified. For an authorised trial, start with an unused Invitation and run `CELLS_JOIN_OAUTH=1 npm run organizations`. This replaces the existing-account test form with provider sign-in. Use the provider’s own page for credentials. Creating an Organization asks separately for permission to prove the identity to the local Group Host. External resolution can contact the public identity directory. A refusal stops creation. Keep the Group data fictional.

## Connect an assistant

Stop the browser-only Cells process with Ctrl+C. Configure a local stdio MCP server with `npm` as its command and the following arguments, replacing the path with the absolute path to this checkout.

```text
--prefix /path/to/cells --silent run organizations -- mcp
```

This process serves the browser too. Run only one Cells process at a time. Ask the assistant to sign in. Open its link, enter Clara’s credentials in the browser and approve the connection. Ask it to list Organizations, open Wildflower and list the Tables in Wildflower Ski Days. It can also create Organizations and Databases. Sign out of the assistant separately.

## What survives the restart?

The local PDS hosts personal identities. The Group Host stores each Organization’s private profile, membership and Cells history in separate Spaces. The first history entry links the creator’s Cells Account ID to the verified DID. Each Database records its creator’s Account ID. The Group Host can read the records. Keep its Docker volumes private.

The operator keeps Invitations, registrations, setup progress and protected grants under `~/.cells/organizations`. Keep this folder private too. Losing it can prevent sign-in or reopening a Group. A handle can change independently of a Cells ID.

## Check the records independently

Stop Cells and its services first. Install Chromium and run the independent check from the checkout.

```sh
npx playwright install chromium
npm run test:organizations
```

The test creates a separate, disposable Compose project. It stops the first Cells process and recreates the containers with their volumes. A fresh reader receives a separate read-only grant. It must discover both names, the original IDs and the creator from the private events. The host must refuse a write. An older history without a DID leaves the person unconfirmed. This checks another copy of Cells reading the same Group Host. Moving a Group to another host remains a separate experiment.

## Stop, replace Invitations or reset

- After disconnecting the assistant or pressing Ctrl+C, `npm run organizations -- stop` removes the containers and retains their volumes.
- If an Invitation email is missing, start with `npm run organizations -- reissue`. This replaces outstanding demo links and leaves accepted Accounts alone.
- **Reset deletes this demo’s identities, Group data and inbox.** With Cells stopped, use `npm run organizations -- reset` only to discard the demo. This moves the operator folder aside and prints its new location. Those files alone cannot restore the deleted services.

See the [verification notes](../iterations/008-create-an-organization-locally/verification.md) for the checks that have run.
