# Model Context Protocol

The [MCP server](src/index.ts) turns an assistant's tool calls into commands and queries for the [application](../application/README.md). For publication it asks for confirmation of a fresh preview before submitting approval. The [host](../host/src/stdio.ts) connects the server to standard input and output.
