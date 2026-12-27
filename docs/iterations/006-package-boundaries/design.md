# 006 · Package boundaries

A developer changing a rule, adapter or test should be able to find its owner from the [package map](../../../packages/README.md). Replace the local package with a host that assembles the application, HTTP, MCP, storage and publishing packages. The host chooses the storage backend, starts the selected server and controls diagnostic output. Adapters depend on the application's [ports](../../adrs/0004-isolate-io.md).

Keep the [shared examples](../../../features) at the repository root. The private [acceptance workspace](../../../packages/acceptance/README.md) owns the Cucumber configuration, step definitions and [three drivers](../../adrs/0005-share-cucumber-features.md). Put focused tests with their owner. Keep the existing root commands, stored events, demo behaviour and interface contracts intact.
