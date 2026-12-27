# Host

The [Node.js host](src/index.ts) chooses the Account and storage backend, opens the application and starts publication delivery when configured. It also manages the [Group Host connection](src/group-host.ts) for the Rooms demo and controls what errors reach the logs.

From the repository root, `npm start` launches the [HTTP server](src/http.ts) after a UI build. `npm run --silent mcp` launches the [MCP server over standard input and output](src/stdio.ts). See the [private Table demo](../../README.md#run-the-local-private-table-demo) for arguments.
