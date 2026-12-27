# Technical knowledge base

## Backwards compatibility

Cells has no deployed clients. Until we deploy the first one, make breaking changes freely. Update callers, tests and examples together and remove support for obsolete interfaces. Revisit this policy before the first deployment.

We still need to be able to interpret stored events, as [ADR 0003](../adrs/0003-use-emmett.md) requires.

## Further reading

Patterns and research worth revisiting as Cells evolves. See the [architecture decision records](../adrs/README.md) for choices we’ve made.

- [Dynamic Consistency Boundaries](dynamic-consistency-boundaries.md) — How could a publisher approve exactly what they reviewed when several hosts can accept writes?
- [Reusable React components](../react-components.md) — How could one editor work across different Tables?
