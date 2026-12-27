# Keep Database and Publication history in the Organization’s private Space

## Status

accepted

Builds on [0003 · Use Emmett](0003-use-emmett.md), which left event storage open.

## Context

When Bryan adds a child to Wildflower’s roster, his choice of sign-in provider should have no bearing on where the child’s details live. When NCLT publishes a View, Cells needs to remember what NCLT authorised and which changes it has verified publicly, even if it loses its local index.

An [AT Protocol Space](https://atproto.com/guides/spaces) can span several repositories. Writing as individual members would distribute history across their providers and leave Cells to reconcile concurrent changes across repositories. A local event store would simplify transactions and recovery from network outages, but moving the Organization’s repository would leave the authoritative history behind.

## Decision

For hosted Cells, keep the authoritative **Database** and **Publication** events in separate Emmett streams in the Organization’s own repository in one private Space. Write as the Organization. Record the initiating Account privately for user actions. This gives each stream one place to check its version and keeps its history with the Organization. Only authorised View output and its public schema go to the public repository.

The histories have the same restricted audience today. One Space keeps a single access policy for them. A Space per Database would limit the impact of an accidental grant at the cost of managing separate policies. Revisit the boundary before different audiences can read different histories. The decision leaves the storage of membership and other Sharing decisions open. Local and in-memory [adapters](0004-isolate-io.md) remain available for development and testing.

## Consequences

**Easier**

- Changing administrators leaves existing history in place.
- Cells can rebuild the grid and identify work still awaiting confirmation from private history. Public readers need no access to that history.

**Harder**

- Saving depends on the host and valid [permission to act as the Organization](https://github.com/bluesky-social/group-host/blob/6dbd057ef546ce854e514de7f0bc92aab8c4c956/docs/design/signing-in.md#L144-L158). Local processing state is disposable. Credentials and recovery arrangements need separate protection.
- Each stream has its own version. Cells must check the actor’s authority and bind approval to the intended View and Fields. A new Field needs its own approval before it can become public.
- A public write can succeed before Cells records confirmation. After a lost reply Cells must check the public repository to resolve the outcome.
- Anyone with access to the event repository can potentially read past values across Databases. Restrict it to trusted readers. Space access controls do not encrypt data from the host or protect against privileged changes to history. Before using real private data, address [retention](0003-use-emmett.md#consequences) and pass the [independent checks for access and recovery](../discovery/experiments.md#e6--can-other-tools-and-hosts-honour-the-rules-h11-h12-h17).

[002](../iterations/002-emmett-atproto/design.md) exercised a personal Space on a reference PDS. [003](../iterations/003-publish-the-rooms-view/design.md) will check the Organization path on a real Group Host.
