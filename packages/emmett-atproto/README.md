# emmett-atproto

This adapter stores Emmett event streams in a private AT Protocol Space. The [Cells storage package](../storage/README.md) uses it, and any Node.js 24 application using Emmett 1.0.0-rc.2 can use it directly.

Supply a Space, owner repository, dedicated append-only collection and authenticated Fetch (OAuth or disposable session). Use a trusted HTTPS PDS or loopback HTTP.

```ts
import { openAtprotoEventStore } from "emmett-atproto";

const store = openAtprotoEventStore({ pds, space, repo, collection, authenticatedFetch });
const before = await store.readStream("roster");
await store.appendToStream("roster", [{ type: "EntryAdded", data: { label: "Example" } }], {
  expectedStreamVersion: before.currentStreamVersion,
});
const after = await store.readStream("roster");
```

- **Read.** An empty stream starts at `0n`. Reads scan collection pages with `com.atproto.space.listRecords`, check continuity and return events in ascending bigint position. `listStreams()` returns names and first events.
- **Append.** Each event becomes a private record with a versioned envelope and JSON payload. The PDS must support atomic `com.atproto.space.applyWrites` creates. Send 1–200 events and at most 1,000,000 request bytes.
- **Recover.** Version mismatches throw Emmett’s `ExpectedVersionConflictError`. After transport failure, reread history and check your intent ID. Retrying at the same expected version cannot duplicate committed positions.
- **Data.** You own the event schema. Use plain JSON objects for data and custom metadata. An optional `metadata.timestamp` Date round-trips. Reads include schema version and message ID. Stream name, position, checkpoint and global position are reserved.

Only Space routes are used. Restrict session permissions. Privileged actors can overwrite or delete history outside the adapter. Authentication, global ordering, subscriptions, schema transforms and tamper recovery are outside its scope.
