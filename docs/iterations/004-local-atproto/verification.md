# Iteration 004 · Rooms on a laptop · Verification

The [Ubuntu 24.04 run at 410c644](https://github.com/impact-works/cells/actions/runs/51460255104) passed Compose validation, typecheck, unit tests, both live Group Host tests and the Playwright demo. Matt opened the private Rooms grid directly, a second launch failed and publication succeeded. With Cells open the reader saw three Rooms, then four with original IDs intact. This allowed removal of the Linux-only fixture. See the [live runbook](../003-publish-the-rooms-view/reproduce.md).

- The real PDS rejected the numeric service DID (HTTP 400). Using localhost for the proof audience and numeric loopback for HTTP fixed provisioning.
- The first local Group Host attempt failed loading dependencies before assertions. Local `npm run verify` passed separately without Docker.
- Interrupting startup reproduced a stale lock. The test passed with the OS releasing the lock on exit.
- The browser now waits for the fourth YAML entry because Published can persist between polls. Inspection revealed the race. The first Ubuntu run passed.

Use the [Rooms workflow](../../../.github/workflows/rooms.yml) for later revisions. Apple Silicon emulation and the [Mac walkthrough](../../../README.md#publish-the-rooms-view-on-your-laptop) remain for Matt to verify.
