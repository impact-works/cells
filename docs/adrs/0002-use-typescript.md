# Use TypeScript across Cells

## Status

accepted

## Context

The [application and its callers](0001-share-one-application-package.md) need to agree on the shape of commands, results and errors. A change to how we identify a linked record can affect several packages at once.

## Decision

Use TypeScript for the Cells application, adapters and front end. A common language lets us check changes to shared contracts across packages as we develop. Separate languages with generated clients would also work, at the cost of maintaining a contract generation step for the first iteration.

## Consequences

**Easier**

- The compiler can flag callers that still use an old command shape.
- [Emmett](0003-use-emmett.md) and [React](0006-use-react.md) fit the same language and tooling.

**Harder**

- Consumers can become coupled to application internals if packages expose more than their public contracts.
- Types disappear at runtime. Incoming data and values for user-defined Fields still need runtime validation.
