# Storage

These adapters implement the application's [StreamStore](../application/src/store.ts) using [memory](src/memory.ts), [SQLite](src/sqlite.ts) or an [AT Protocol Space](src/atproto.ts). They translate Emmett events and version conflicts into the forms Cells expects. The [same tests](tests/store.test.ts) check how each backend handles stale writes and discovers streams.
