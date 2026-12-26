# Iteration 003 · Publish the Rooms View · Verification

**23 December 2026.** Managed scratch verified clean archives of `5da9f5b8b0bea4388c804a97cf93bf0857b9d39a` with Node.js v24.21.0 and Chromium 156.0.8078.47. All three commands exited 0. See the [Group Host runbook](reproduce.md).

| Command | Observed result |
| --- | --- |
| `npm run verify -- --archive 5da9f5b8b0bea4388c804a97cf93bf0857b9d39a` | Clean install, runner, types, 66 unit tests, build, 22 browser tests, landing and audit passed. All four drivers passed 11 publishing and four private Table scenarios each. |
| `npm run test:group-host` | Both tests passed on loopback Group Host 0.15.0 at `538c4f5`. After MCP approval, the reader returned three Rooms twice with Cells stopped. Restart rotated the refresh token and replayed the View without changing the public commit. Pottery studio appeared automatically with all original IDs intact. A Tenant save changed neither YAML nor commit. Anonymous private reads failed. Public collections contained only the Lexicon and Rooms. The CAR passed private marker checks. |
| `npm run test:atproto` | The disposable 002 runner passed three live adapter tests, seven store tests and four private Table scenarios on the [published PDS and dev-env packages](../002-emmett-atproto/verification.md). |

Evidence under `$BB_THREAD_STORAGE/003/5da9f5b8b0bea4388c804a97cf93bf0857b9d39a/` includes the report, sanitised logs and browser run `2026-12-23T08-35-26-283Z-wHakKr`. Captures cover summary, Published and Update pending at 1440 × 900 and 390 × 844. At 390 px the Grid view label initially wrapped. Final captures show it on one line, visible confirmation actions and the fourth Room during retry.

Live tests used fictional data and disposable loopback hosts. Browser failures used a repository fixture. SDK checks cover server authorisation and elicitation under the design’s client trust assumption.

At `56002d6` the browser recovered from two Escape presses during confirmation. In that version, failed status checks paused editing and preserved drafts. A status failure or observed switch to Public required an explicit save. Publication could still occur between polls.

A manual Chromium check with seeded Group Host returned three YAML entries with Cells stopped, then four after a fresh grid process added Pottery studio and stopped. The first three stayed byte-identical. With the repository fixture, an SDK approval after the 60-second timeout left the View private with zero public writes and a generic transport diagnostic. Outputs are under `$BB_THREAD_STORAGE/003/56002d65acdf3648eefa35b89fe6de16f9235a74/grid/`.
