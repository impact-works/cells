# Host

[One Node process](src/join.ts) serves the signed-in browser, public Views and [Streamable HTTP MCP](src/connector.ts) on a separate loopback port. [Installation](src/installation.ts) locks the private data directory. [Organizations](src/organizations.ts) checks access against private Group history and coordinates delivery with [Publications](src/publications.ts).

See [running Cells](../../docs/development/running.md) for startup, operator access and development data.
