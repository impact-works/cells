# Build the front end with reusable React components

## Status

accepted

## Context

Wildflower links Kids to Seasons. The 606 example links Rooms to Tenants. The same interaction must work with user-defined Tables and Fields, including ones we have never seen. Bespoke screens would be quick for two examples but would embed the examples in the product.

## Decision

Build the Cells front end with [React](https://react.dev/learn/thinking-in-react) and [TypeScript](0002-use-typescript.md). Compose reusable components around interactions such as choosing a linked record. React components manage interaction state and convey user intent. The [application](0001-share-one-application-package.md) decides which records the actor may see and whether a change is allowed.

## Consequences

**Easier**

- Improvements to one editor can benefit every Table that uses it.
- A component can be exercised in isolation with example data.

**Harder**

- We must coordinate focus, keyboard interaction, pending edits and rejected changes across components.
- Premature generalisation can make a component harder to change. Use concrete examples to test its interface.

[Component research](../development/react-components.md) discusses possible tools and how to evaluate them. Library selection remains open.
