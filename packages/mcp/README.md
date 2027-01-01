# Model Context Protocol

The [MCP server](src/index.ts) turns an assistant's tool calls into commands and queries for the [application](../application/README.md). For publication it asks for confirmation of a fresh preview before submitting approval. The [host](../host/src/connector.ts) checks the assistant’s credentials on each HTTP request. The anonymous reader exposes only `read_public_view`.
