# Iteration 004 · Run the Rooms demo on a laptop implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Matt opens NCLT's private Rooms on his laptop, confirms publication, and reads three then four Rooms as YAML with Cells still running.

**Architecture:** Compose runs Group Host and the upstream development PDS and PLC in one network namespace. Native Node supervises the demo and owns the credentials. The existing reader needs public coordinates alone.

**Tech Stack:** Node 24, npm, Docker Compose v2, Group Host 0.15.0, Playwright, GitHub Actions.

**Spec:** [Iteration design](design.md)

**Iteration:** Technical change to the 003 environment. Keep the existing domain model, [examples](../../../tests/features/publish-rooms.feature) and live tests. Matt will run the Apple Silicon check. Use GitHub Actions on Ubuntu for Linux.

## Global Constraints

Fictional accounts only. Publish only the Group Host port on 127.0.0.1, with the same URL inside and outside Compose. Keep the UI on port 4173. Use owner-only grant storage outside the checkout. Never log credentials. Only the interactive confirmation makes Rooms public. Keep ordinary tests, SQLite and 002 independent of Docker.

## Review Focus

Check the actual proof audience, rotation, startup deadline, isolation of repeated runs, port collisions and cleanup. Test public reading with the native host still open. Retire the Linux shim only after the Compose tests pass.

---

### Task 1: Provision the real local services

**Acceptance:** A fresh network produces a scoped grant for NCLT with Matt as member. Only Group Host is exposed. The 003 live suite can use that grant on a Docker host.

**Files:** Create `demo/compose.yaml`, `demo/Dockerfile`, its build ignore file, `demo/package{,-lock}.json`, `demo/identity.mjs`, `demo/provision.mjs` and `scripts/demo-network.ts`. Adapt `tests/support/group-host-fixture.ts`.

**Interfaces:** `startNetwork(project: string, port: number, config: string): Promise<void>` writes the 003 config once. `stopNetwork(project: string, port: number): Promise<void>` tears down only that project.

- [x] Point the existing live fixture at a unique project and port. Run `npm run test:group-host` and distinguish setup failures from assertions.
- [x] Run the pinned upstream services and get a fresh PDS proof for each member operation. Reuse 003's OAuth setup and revoke the temporary grant.
- [x] Check Compose configuration and run the unchanged live assertions for privacy, concurrent appends, refresh and independent YAML. Commit the harness.

### Task 2: Open Rooms and read YAML while Cells runs

**Acceptance:** The first working example in the design passes in one browser session. A second launch cannot consume a grant in use. A damaged demo requires explicit reset.

**Files:** Modify `scripts/nclt-demo.ts`, `package.json` and add `scripts/demo.ts`, `tests/demo.test.ts` and `tests/demo-live.test.ts`.

**Interfaces:** Use Task 1's network functions. Expose `npm run demo`, `npm run --silent demo:yaml` and `npm run demo:reset`.

- [x] Exercise exclusive ownership and stale state locally. Assert a concurrent launch cannot reach the callback and a partial setup cannot seed again. Run `node --import tsx --test tests/demo.test.ts`.
- [x] Build and serve the native grid as Matt, seed only a fresh demo, hand public coordinates to the existing YAML script and scope reset to demo state. Repeat the focused checks.
- [x] Use Playwright to check the private seed, confirmation, three public Names, Pottery studio and unchanged IDs against the real host. Exercise a conflicting launch. Commit.

### Task 3: Verify on Linux and document the Mac run

**Acceptance:** An isolated Ubuntu job runs both live checks. Matt can repeat the walkthrough using the README alone.

**Files:** Add `.github/workflows/rooms.yml`, update `README.md`, [verification record](verification.md) and the 003 reproduction guide. Retire the superseded fixture and C override after live success.

**Interfaces:** Use the Task 2 commands, `npm run test:group-host` and `npm run test:demo`.

- [x] Validate Compose on Ubuntu 24.04, install Chromium, run the two live suites with a time limit and clean up disposable projects.
- [x] Document setup, expected output, emulation, reset and recovery. Check links and run `npm run verify` separately without Docker.
- [x] Review the changes and check actual CI results. Record unverified boundaries, including Matt's Mac run. Commit on 004.
