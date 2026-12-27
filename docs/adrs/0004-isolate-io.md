# Isolate I/O with ports and adapters

## Status

accepted

## Context

Creating a Database, linking records and publishing a View involve storage or remote services. We need to exercise the real [application rules](0001-share-one-application-package.md) frequently, including when a dependency fails or we have no external accounts.

## Decision

Use ports and adapters. The application defines the operations it needs from databases, the event store and third-party APIs such as the AT Protocol host. Adapters implement those operations. Use in-memory fakes for I/O in [application-level Cucumber scenarios](0005-share-cucumber-features.md). Keep the real command handlers, decisions and projections in the test.

Calling provider SDKs directly from a use case would be shorter, but would make a test of that use case depend on provider-specific calls.

## Consequences

**Easier**

- Each scenario can start with isolated state and simulate failures without touching live data.
- We can change providers without changing the language of the use cases.

**Harder**

- Fakes can drift from real adapters on concurrency, error handling and access. Both need checks against the same observable contract.
- A passing fake cannot demonstrate that a real Space protects records. [Independent checks with fictional data](../discovery/experiments.md#e6--can-other-tools-and-hosts-honour-the-rules-h11-h12-h17) must pass before a trial with real private records.
