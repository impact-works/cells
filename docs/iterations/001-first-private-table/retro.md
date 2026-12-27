# Retro · First private Table

**Agreed priorities.** Start with repeatable verification, then bring visual feedback into the first clean browser run. [See the decision and deferred work](#human-priorities).

**Scope and goals.** Dec 20–21, 2026, Vancouver time. From design and plan through implementation, review, disk recovery, verification of `0f41232`, local merge and interactive preview. The approved example used fictional data to exercise creating a private Table, finding it after a restart and reading the same history through React and MCP. This retro looks at the working conditions for clean, robust code, fast and thorough feedback, and a good user experience. [Design](design.md) · [Plan](plan.md)

**Participants.** Delivery lead and collaboration participants via the parent relay. BB roster includes the design reviewer, application implementer and reviewer, MCP implementer and two reviewers, React implementer and four review passes (early inspection, task review, provisional fixes and runtime/visual evidence), whole-branch reviewer, final fixes implementer and final re-reviewer, and disk recovery operator. Round coverage is tracked below.

## Objective

- **Design and handoffs.** The design reviewers found the scope usable. One pointed out that the fresh-process restart requirements lived in the verification section, while the other identified a mismatch between the visual reference's blank-row interaction and the demo's create-once boundary. The design and brief carried the resulting draft-row decision into implementation. The reviewer had no current reference screenshot during design, while Task 3 later had a saved reference. [Design](design.md) · [Plan](plan.md)
- **Evidence that travelled.** Shared scenarios, task briefs, revision-bounded diffs and reports let independent reviewers focus on behaviours and reuse clean runs. Some packages were harder to inspect: reviewers encountered a large lockfile or diff, a nested installed adapter in Task 1, and a missing SDK install in Task 2. The Task 1 reviewer could inspect installed adapter code but had only summaries for some runs and no saved concurrency smoke output. Task 1's adapter test caught a valid append failing after a rejected stale write. Task 2's clean install exposed an omitted runtime peer dependency after the lockfile changed. The Task 2 reviewer lacked the installed SDK needed to verify its validation behaviour independently. The later application-level tests establish the outcomes for the malformed inputs exercised. See `task-1-report.md`, `task-2-report.md` and `review2.md` in the delivery ledger folder.
- **Disk and verification.** The Task 1 clean install used a temporary npm cache outside managed scratch. Its reviewer flagged the host instruction mismatch. Later tasks used the scratch runner. Later, the managed runner refused new work at the 85% threshold, with root usage reported at 87%. One admitted browser RED run reached the expected missing control in three scenarios and stalled in teardown. Provisional source reviews identified a denial state and raised shutdown, request-header and timeout concerns. A small Node probe reproduced one shutdown condition in isolation. The two React commits and the browser predictions awaited runtime verification. The recovery operator reported recovering 827 MiB and passing the guard twice at 84%, with about 138 MiB of headroom before the threshold. The final fixes implementer separately reported a sandbox approval requirement to invoke the scratch wrapper. The contributions of individual caches and host load to the disk pressure and teardown stall remain unknown. See `task-3-report.md`, `review3.md` and the disk recovery report.
- **Visual feedback.** At `144ca97`, 17 browser tests passed, yet screenshots exposed the collapsed empty-home icon and a monospace fallback on the verification host. Separately, the whole-branch reviewer reproduced wrapping at 390 px with a static four-Table Chromium probe using the shipped CSS. The earlier browser coverage missed that state. The final fix wave reproduced all three problems with focused failing tests, checked the fixes with passing tests and retook screenshots. A long label's ellipsis had an assertion but the reviewer did not see a matching capture. See `final-review.md`, `final-fix-report.md` and `merged-0f41232/screens/`.
- **Merge and preview.** The delivery lead reported repeating the same scratch check on a clean `0f41232` before and after the local merge. The final `merged-0f41232/verification.log` identifies the revision and records 36 passing unit tests, 20 passing browser tests and four shared scenarios passing in each of four runs: in-memory direct, SQLite direct, MCP and Chromium. Build, typecheck, landing-page regressions and dependency audit passed. The runtime reviewer could reuse the earlier log and screenshots without rerunning but had to infer the exit status from the script and log ending. The delivery lead used a temporary loopback adapter for the session-only preview with fictional data. Preview setup is the delivery lead's account.
- **Coverage.** All 15 BB perspectives and the delivery lead and collaboration-only design reviewer contributed. One BB account was recovered from its turn log and matching final summary. Some early browser RED evidence is incomplete, as the runtime and whole-branch reviews recorded.

## Reflective

- **Confidence from specific evidence.** The design reviewers reported relief at finding the fresh-process requirement and energy from spotting the blank-row interaction mismatch. The application implementer described surprise at the version-conflict failure and a productive shift once a small test let them compare adapter releases. The MCP implementer found the dependency failure after a clean audit frustrating, then regained confidence when the same scenarios passed after a fresh install.
- **Useful reviews with real limits.** Several reviewers described quick, satisfying reviews when the brief, focused diff and failing and passing runs answered the same question. Others reported friction from a large diff, digging outside it to check related code, finding dependencies in a nested workspace or searching for a Chromium or Playwright version. The provisional fix reviewer found their own package focused. They could confirm source changes and were frustrated that the remaining checks had to wait for a run.
- **Delay and recovery.** The React implementer described the frustration of finally reaching the expected failing browser page and then losing progress in teardown. Finding the stale grid during source review made the wait feel productive. The delivery lead and Task 3 reviewers described similar frustration at the lack of a verified browser run. The disk operator found the cutoff frustrating despite several GiB reported free, useful as a clear recovery target and fragile given the narrow margin after cleanup.
- **The browser suite and what people could see.** The runtime reviewer and delivery lead reported that the rendered icon and font changed their confidence in the passing counts. The whole-branch reviewer found it satisfying to turn a narrow-layout hunch into a measurable result with the separate static probe. The final fixes implementer and re-reviewer said the focused failing and passing tests increased confidence in the retaken screens. The final re-reviewer's visual scope was three named captures, with broader coverage owned by the delivery lead.
- **Coverage.** All 15 BB contributors, the delivery lead and the collaboration-only design reviewer replied. Participant corrections are reflected in the Objective synthesis.

## Interpretive

- **Separate review verdicts from runtime verdicts.** The revision-bound diff, brief, script, logs and captures let reviewers work independently and check specific claims using the same evidence. A provisional verdict gave source findings somewhere to go while keeping the outstanding browser checks visible. The benefit is clear in individual handoffs, and the cost or net time saving of repeated review passes remains unmeasured. Raw runs, relevant unchanged code and explicit status matter most when the reviewer cannot repeat a check.
- **Protect the next chance to run a test.** The 85% guard provided a clear stop and recovery criterion. The single temporary scratch lease and stalled browser teardown made the wait for the next observation unpredictable. Reusing exact-revision evidence eased pressure to repeat installs and suites. Which jobs drove the disk pressure, how durable the recovery was and how much earlier a preflight would have helped remain open.
- **State what each check proves.** The explicit fresh-process check made recovery distinct from ordinary navigation. The early adapter check and clean MCP startup found failures outside the happy path and dependency audit. Source reasoning and a Node probe supported specific provisional findings. The browser suite exercised particular cases, with uncertainty about whether each earlier prediction and each assertion tested the intended condition.
- **Give visual review its own evidence.** The text-only design reviewer wanted a more checkable reference. The saved Task 3 reference helped with direction, while viewport, state coverage and rendered fonts still depended on how evidence was gathered. The screenshots exposed the icon and typography issues, and the separate static probe exposed four-Table wrapping. Earlier planned captures might have moved feedback forward, and exploratory review still has value for states nobody planned. Verification was specific to its Chromium, host and exercised viewport combinations.
- **Treat preview as a handoff.** A tested loopback application and a session-only preview have distinct setup requirements. The temporary adapter worked in the delivery lead's account. Setup time, repeatability and independent viewer confirmation remain unknown.
- **Coverage.** All 15 BB contributors, the delivery lead and the collaboration-only design reviewer replied.

## Decisions

The team proposed five experiments. The action IDs stay fixed so the discussion and the final priorities refer to the same proposals.

### A1 · Repeatable verification with saved evidence

Clean runs exposed real failures and supported several reviews, while missing command status and some unsaved test output left reviewers inferring results or relying on summaries. Try one project verification command with full and focused runs that saves the tested revision, browser version, per-command status and logs or captures, then check whether an independent reviewer can resolve each outstanding test from the evidence without using another scratch lease.

### A2 · Earlier scratch checks and bounded browser jobs

The disk guard protected the host but surfaced late during React work, and a stalled teardown held the only scratch lease. Check admission when picking up verification and try a supervised browser job time limit, then check whether refusals surface before dependent work and a deliberately stalled job releases the lease within the limit.

### A3 · Visual evidence on the first clean browser run

Passing browser tests missed a collapsed icon and host font fallback found in screenshots, and a separate 390 px probe found wrapping with four Tables. Name the reference and required states in the brief, including a representative multi-Table viewport, and check that the first clean run's captures and font result let a reviewer judge those states before final review.

### A4 · Put the restart requirement beside the scenario

The return scenario read alone left a design reviewer unsure whether navigating away and back counted, so a builder starting there could miss the stronger persistence requirement. Add a nearby pointer to the verification section and check whether the next builder's first plan includes a fresh process, empty caches and original identity checks without prompting.

### A5 · Focus review packages on evidence and dependencies

Generated diffs forced some reviewers to read packages in pieces, while others had to search for unchanged code or rely on reports about unavailable dependencies. Try an indexed package with a lockfile summary and links to full changes and relevant unchanged contracts, then check whether the next reviewer can cite the evidence in one focused pass and still inspect dependency changes when needed.

All 15 BB contributors, the delivery lead and the collaboration-only design reviewer contributed. Several asked for smaller review packages and others wanted more unchanged context. The proposal uses an index so reviewers can reach both the focused diff and the supporting code. The proposals also reflect requests for explicit provisional test checks and focused coverage for dependency changes, including clean MCP startup and the SQLite append-after-conflict regression.

## Human priorities

Matt chose two experiments for their expected benefit relative to the effort.

1. **A1 · Repeatable verification first.** Save enough evidence from one run for another reviewer to tell which checks passed, failed or were blocked without repeating the run.
2. **A3 · Earlier visual feedback next.** Use that first clean browser run to give reviewers screenshots of representative states, including a narrow screen with several Tables, while there is still time to fix layout problems.

**Deferred**

- A2 · Protect browser test capacity with earlier scratch checks and browser job time limits.
- A4 · Clarify the restart requirement beside the return scenario.
- A5 · Improve review packages with an index and dependency summaries.

No owner or follow-up date was assigned. Implementation awaits a separate request.
