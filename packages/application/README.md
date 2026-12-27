# Application

The [application](src/index.ts) decides which changes an Account can make and builds the answers to queries from saved events. Both the browser and MCP use these rules. The host supplies a [stream store](src/store.ts) so the same rules work with different storage backends.

See the [application tests](tests/application.test.ts) for examples of access checks, edits and retries.
