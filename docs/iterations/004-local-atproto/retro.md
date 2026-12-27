# Retro · 004 · Rooms on a laptop

**Scope and goals** · 23 December 2026, 15:13–23:23 Vancouver time, from the [first design](https://github.com/impact-works/cells/commit/fb43ac7) through the [main run](https://github.com/impact-works/cells/actions/runs/51525813048). The [plan](plan.md) aimed to open a fictional NCLT as Matt on a laptop, keep Rooms private until confirmation and demonstrate three then four public Rooms through an independent reader while Cells stays open. Keep setup simple and preserve the live checks while retiring the Linux workaround.

**Participants** · The implementer facilitated (@thread:thr_bwt96f896u). The design reviewer (@thread:thr_79xb3nex8b) and implementation reviewer (@thread:thr_g854h8qtb4) each answered all four rounds. Both reviewed by inspection.

## Objective

Both reviewers replied and reported no delegates. The design reviewer checked Group Host source and packaging at Cells `c3234c9`. The upstream checkout lacked the exact pinned revision. The review identified the invitation default, amd64-only release and signed URL constraint. The [Compose setup](../../../demo/compose.yaml) addresses all three. A real PDS rejected the numeric service DID with HTTP 400. Using localhost in the proof audience while retaining the numeric HTTP URL allowed setup.

The [first Ubuntu run](https://github.com/impact-works/cells/actions/runs/51460255104) passed before we retired the C workaround. Reviewing through `410c644` still exposed two risks. Interrupting startup left reset locked, reproduced in a child process. The previous Published label could satisfy the fourth Room check too soon, reproduced with a delayed reader in isolation. Both fixes passed [on the branch](https://github.com/impact-works/cells/actions/runs/51461228818) and on main. Each of the three Ubuntu runs took just over two minutes. Apple Silicon remains unchecked.

**Follow-up from [003](../003-publish-the-rooms-view/retro.md#human-priorities)** · The new [browser journey](../../../packages/acceptance/demo-live.test.ts) passed first time. It covers the launch link, a second launcher and publication while the grid stays open, gaps in the older MCP restart test. The first local live attempt stopped at dependency loading. Separate tests reached the intended failures for concurrent entry and partial setup. Exploration after review interrupted a slow, stubbed Docker command with SIGINT and SIGKILL. Both times reset was blocked during startup and available after exit. This did not exercise a real interrupted image build.

## Reflective

The design reviewer found it satisfying to turn a startup worry into a one-line invitation setting and frustrating to have no Docker to check networking. They corrected their assumption that the PDS would accept the proposed audience. The PDS rejected the IP-based did:web value.

The plan and implementation reviewer valued the two-minute limit but felt uneasy reporting untested findings. Tracing startup showed how late signal handling starts and let them dismiss a separate busy-port concern because seeding and metadata persistence happen before the UI claims its port. As implementer, I found the clean Ubuntu run reassuring about replacing the old fixture. I was surprised how little it told me about pressing Ctrl+C during setup.

## Interpretive

Both reviewers pointed to gaps between steps. Reading the server source revealed a default, while only the real PDS settled what it would accept. The first live run exercised successful setup and fast publication. Tracing the interval between acquiring the lock and installing signal handlers, and between saving a Room and refreshing the label, exposed risks that the run left open.

The [current workflow](../../../.github/workflows/rooms.yml) now runs a [child interruption test](../../../scripts/demo.test.ts) and the browser test waits for updated YAML. Interrupting Docker itself at each stage and Apple Silicon timing remain untested. Linux bind-mount ownership was raised again, but [native Node writes the grant](../../../scripts/demo-network.ts) without a credential bind mount. Restarting the Docker services is distinct from the existing Cells restart test and outside the requested walkthrough.

## Decisions

The design reviewer proposed naming assumptions and how to test them. The implementation reviewer proposed a permanent interruption check if it earns its place. I split the first idea into two small trials and recommend a one-off experiment for the third. The actual fix uses a SQLite file lock. Restoring the old lock would already fail the child test, so that alone would not justify another CI step.

### A1 · Test what happens between steps

The browser could still show Published for three Rooms after Matt saved a fourth, so the test could read the previous result even on a successful save.
Give the explorer one question about an interruption or delay and check whether they can expose a failure the normal walkthrough misses by observing the result independently.

### A2 · Flag untested assumptions in design review

We checked the Group Host source but still assumed the PDS would accept the proposed audience, which blocked setup.
Label consequential claims as observed in a run, read in source or assumed, then check the riskiest assumption against the real service before building the rest of the workflow.

### A3 · Interrupt one real Docker build

The child test proved the lock releases, but our Docker stand-in couldn’t show whether a cancelled first build leaves containers that block recovery.
Try one interrupted cold start on Ubuntu and keep a permanent check only if it catches a distinct failure during retry or reset and adds under two minutes.

## Human priorities

**Closed with no actions.** Matt judged that none of the three proposals warranted a change. Drop A1, A2 and A3 with no follow-up.
