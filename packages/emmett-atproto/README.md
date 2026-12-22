# emmett-atproto

A Node.js 24 TypeScript adapter for full-stream reads and exact-version appends using Emmett 1.0.0-rc.2. The workspace package takes a pre-created Space, its owner repository, a dedicated event collection and an authenticated Fetch implementation. A host can supply its OAuth session fetch or a disposable account session fetch.

```ts
import { openAtprotoEventStore } from "emmett-atproto";

const store = openAtprotoEventStore({ pds, space, repo, collection, authenticatedFetch });
const before = await store.readStream("roster");
await store.appendToStream("roster", [{ type: "EntryAdded", data: { label: "Example" } }], {
  expectedStreamVersion: before.currentStreamVersion,
});
const after = await store.readStream("roster");
```

The empty stream is at `0n`. Events read back in ascending bigint position with their schema version, message ID, stream name and position. Supply plain JSON objects for data and custom metadata. An optional Date in `metadata.timestamp` round-trips as a Date. Stream position, stream name, checkpoint and global position are reserved. Each event is one distinct private record, with a versioned envelope and JSON event payload. The caller owns its domain event schema.

`listStreams()` returns names and their first events. The adapter scans collection pages and checks stream continuity. Use a dedicated append-only collection on a PDS that supports authenticated `com.atproto.space.listRecords` and atomic `com.atproto.space.applyWrites` creates. Keep batches to 1–200 events and at most 1,000,000 request bytes. An exact-version mismatch throws Emmett's `ExpectedVersionConflictError`. On transport failure the caller should read durable history and reconcile using its own intent identifier. An unchanged exact-version retry cannot append a second copy to the same positions.

The API uses space routes exclusively. It trusts the supplied PDS and session and supports HTTPS origins or loopback HTTP. It provides no whole-space authentication flow, global ordering, subscriptions, schema transforms or tamper recovery. An actor with sufficient PDS permissions can overwrite or delete records outside the adapter. Set the authenticated client's permissions accordingly.
