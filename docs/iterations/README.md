# Iterations

| Iteration | What happened |
| --- | --- |
| [001 · First private Table](001-first-private-table/) | The local prototype let users create a private Table, add a record and find it again after restarting Cells. |
| [002 · Emmett storage on AT Protocol](002-emmett-atproto/) | The new Emmett adapter stored and replayed events in a private Space on a disposable local server. |
| [003 · Publish the Rooms View](003-publish-the-rooms-view/) | With Cells stopped, a separate script read published Room Names from the local server while Tenants stayed private. |
| [004 · Run the Rooms demo on a laptop](004-local-atproto/) | We automated setup with Docker Compose and verified the demo on Ubuntu, leaving the Mac walkthrough untested. |
| [005 · Edit a Cell](005-edit-a-cell/) | Users could correct a Name in the grid or through MCP without changing the published record’s ID. |
| [006 · Package boundaries](006-package-boundaries/) | We split the host and adapters into separate packages and moved the shared scenarios to the repository root. |
| [007 · Join Cells locally](007-join-cells-locally/verification.md) | Matt managed Invitations through MCP. Clara and Bryan joined with new and existing local identities and returned to their own Accounts. |
| [008 · Create an Organization locally](008-create-an-organization-locally/verification.md) | A fresh reader opened Wildflower’s Database on Ubuntu. In the [Mac walkthrough](008-create-an-organization-locally/verification.md#mac-walkthrough), Bryan saw **Database unavailable** at the earlier link and created a separate Wildflower. |
| [009 · One Cells application](009-one-cells-application/verification.md) | One local application supports empty or seeded startup, signed-in Tables and read-only public Views with independent Lexicons. |
| [010 · Connect an assistant over HTTP](010-connect-an-assistant-over-http/verification.md) | The System operator can sign in without an invitation. The running application serves HTTP MCP with each Account’s current Permissions. The Claude Desktop trial remains open. |
