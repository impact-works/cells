# Use Emmett for CQRS and event sourcing

## Status

accepted

## Context

Cells needs to [trace changes](../VISION.md#product-principles) and reconstruct what people see in a grid. A single Link from a Kid to a Season appears from both ends. Storing only the current rows makes simple edits cheap but requires a separate history to explain how those rows came to be.

## Decision

Use [Emmett](https://github.com/event-driven-io/emmett) for event sourcing and command query responsibility segregation (CQRS) in the [TypeScript](0002-use-typescript.md) application. Commands request changes. Accepted changes produce events that form the application’s history. Projections derive the read models that answer queries. A Link can therefore appear on both records from one recorded fact.

[AT Protocol Spaces](../lexicon.md#at-protocol) remain the foundation for permissioned records. Publishing exposes only the approved View output. Application events stay private. The physical event store and how it coordinates with Space writes remain open.

## Consequences

**Easier**

- We can rebuild read models and explain an accepted change from the same history.
- Emmett supplies command handling, projections and an in-memory event store for [application tests](0005-share-cucumber-features.md).

**Harder**

- Old events must remain interpretable. Rebuilding a projection must never repeat external publication. A successful append alone cannot establish that a website can read a publication.
- If Cells records a Link but the Space write fails, we still need to decide what Clara sees on reopening, which source governs reads and how retries avoid duplicate effects. Whether Cells accepts changes written directly to a Space by another app also remains open.
- Correcting a birth date in a View can leave the old value in history. [Retention and deletion](https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing) must cover history, projections and copies before a trial with real private records. The treatment of personal values in events is open.
