# 006 · Package boundaries

Follow the [design](design.md) and record the [verification results](verification.md).

- [x] Extract the four adapters and host. Use workspace exports and declare dependencies where they are used.
- [x] Move the tests, drivers and Cucumber configuration. Check that the root commands still select the intended tests.
- [x] Map the packages, document their responsibilities and repair incoming links.
- [x] Verify a clean install, package dependencies, lint, TypeScript, focused tests, all local Cucumber profiles and browser checks. Record any live services that were unavailable.
