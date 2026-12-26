# Iteration 002 · Emmett AT Protocol adapter · Verification

**22 December 2026.** Both managed scratch jobs passed on clean archives of `f2395eb477a87e2529a5581c30a05ca533bcc2cc` with Node.js v24.21.0. See the [design](design.md) and [PDS runbook](reproduce.md).

| Check | Observed result |
| --- | --- |
| Live Space | Three tests passed on one loopback PDS, personal Space and event repository. Verified duplicate-create rollback, denied anonymous and unrelated Account reads, absence from public reads and repo export, concurrent batches, stale and ahead-of-head rejection, and ordering across pages of 53 events. |
| Wildflower replay | A lost reply after commit caused no duplicate. From an empty directory, a new process rediscovered the Organization, Database, Table, Field and three row IDs and replayed six events in order. |
| Shared checks | Four store tests and four AT Protocol scenarios passed. |
| `npm run verify` | Exit 0. Clean install, runner, types, 40 unit tests, four scenarios per driver, build, 20 browser tests on Chromium 156.0.8078.4, landing and audit passed. |

Published `@atproto/pds@0.7.2` and `@atproto/dev-env@0.10.2` matched the design’s upstream versions. Byte equivalence remains unverified.

Contract tests preceded implementation. Scratch refused the first run at the root filesystem capacity threshold (exit 125), so the initial failure was unobserved.

Two SQLite tests initially inherited `CELLS_STORAGE=atproto` and failed for missing connection details. After selecting SQLite explicitly in the children, a fresh scratch install and UI build passed. Under the same ambient setting, both `browser to MCP restart` and `MCP stdio reports startup failures by SQLite code without disclosing private values` passed.
