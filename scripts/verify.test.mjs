import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

function fixture(t, scripts = {}) {
  const root = mkdtempSync(join(tmpdir(), "cells-verify-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "scripts"));
  copyFileSync(new URL("verify.mjs", import.meta.url), join(root, "scripts", "verify.mjs"));
  writeFileSync(join(root, "package.json"), JSON.stringify({
    private: true,
    scripts: { verify: "node scripts/verify.mjs", ...scripts },
  }));
  writeFileSync(join(root, ".gitignore"), ".verification/\nnode_modules/\n");
  return root;
}

function verify(root, ...args) {
  const env = { ...process.env, CELLS_SCREENSHOTS: join(root, "old-screens") };
  delete env.CELLS_VERIFY_EVIDENCE;
  delete env.CELLS_CHROMIUM_EXECUTABLE;
  const npmPath = process.env.npm_execpath;
  const launcher = npmPath ? [process.execPath, npmPath] : ["npm"];
  const [executable, ...npmArgs] = launcher;
  const result = spawnSync(executable, [...npmArgs, "run", "verify", "--", ...args], {
    cwd: root,
    encoding: "utf8",
    env,
  });
  assert.ifError(result.error);
  const output = result.stdout + result.stderr;
  const reportPath = /^Evidence: (.+)$/m.exec(output)?.[1];
  assert.ok(reportPath, output);
  const folder = dirname(reportPath);
  return { code: result.status, report: readFileSync(reportPath, "utf8"), folder };
}

function browserFixture(t, { build = "node build.cjs" } = {}) {
  const root = fixture(t, {
    build,
    "test:browser:scenarios": "node -e \"console.error('scenario failed'); process.exit(7)\"",
    "test:browser:unit": "node capture.cjs",
  });
  const guides = join(root, "docs", "development");
  mkdirSync(guides, { recursive: true });
  writeFileSync(join(guides, "visual-review.md"), "# Visual review fixture\n");
  writeFileSync(join(root, "build.cjs"), 'require("node:fs").appendFileSync("build-count", "built\\n");');
  const playwright = join(root, "node_modules", "playwright");
  mkdirSync(playwright, { recursive: true });
  writeFileSync(join(playwright, "index.js"), `
    exports.chromium = { launch: async () => ({
      version: () => "143.0.0.1",
      close: async () => {},
    }) };
  `);
  writeFileSync(join(root, "capture.cjs"), `
    const assert = require("node:assert/strict");
    const fs = require("node:fs");
    const path = require("node:path");
    const screens = process.env.CELLS_SCREENSHOTS;
    assert.ok(path.isAbsolute(screens));
    assert.ok(fs.statSync(screens).isDirectory());
    fs.mkdirSync(path.join(screens, "narrow"));
    fs.writeFileSync(path.join(screens, "narrow", "home 390.png"), "first capture");
    fs.writeFileSync(path.join(screens, "grid.png"), "second capture");
    console.log("captured both states");
    process.exitCode = 9;
  `);
  return root;
}

test("browser focus builds once and links captures and raw logs after failures", (t) => {
  const root = browserFixture(t);
  const run = verify(root, "browser", "--archive", "archive from revision 1234");
  assert.equal(run.code, 7, run.report);
  assert.match(run.report, /archive from revision 1234/);
  assert.match(run.report, /Chromium 143\.0\.0\.1/);
  assert.match(run.report, /\| build \|.*\| passed \| 0 \|/);
  assert.match(run.report, /\| browser-scenarios \|.*\| failed \| 7 \|/);
  assert.match(run.report, /\| browser-unit \|.*\| failed \| 9 \|/);
  assert.doesNotMatch(run.report, /npm ci|npm audit|npm run typecheck/);
  assert.equal(readFileSync(join(root, "build-count"), "utf8"), "built\n");
  assert.match(readFileSync(join(run.folder, "logs", "browser-scenarios.log"), "utf8"), /scenario failed/);
  assert.match(readFileSync(join(run.folder, "logs", "browser-unit.log"), "utf8"), /captured both states/);
  assert.match(run.report, /\(screens\/narrow\/home%20390\.png\)/);
  assert.match(run.report, /\(screens\/grid\.png\)/);
  assert.match(run.report, /\(visual-review\.md\)/);
  assert.equal(readFileSync(join(run.folder, "visual-review.md"), "utf8"), "# Visual review fixture\n");
  assert.equal(readFileSync(join(run.folder, "screens", "grid.png"), "utf8"), "second capture");
});

test("browser jobs are recorded as blocked when the build fails", (t) => {
  const root = browserFixture(t, { build: 'node -e "process.exit(3)"' });
  const run = verify(root, "browser", "--archive", "fixture archive");
  assert.equal(run.code, 3, run.report);
  assert.match(run.report, /\| build \|.*\| failed \| 3 \|/);
  assert.match(run.report, /\| browser-scenarios \|.*\| blocked \| — \|.*build/);
  assert.match(run.report, /\| browser-unit \|.*\| blocked \| — \|.*build/);
  assert.deepEqual(readdirSync(join(run.folder, "screens")), []);
});

test("a failed install leaves a partial full-run report and independent checks run", (t) => {
  const root = fixture(t);
  writeFileSync(join(root, "scripts", "verify.test.mjs"), "");
  mkdirSync(join(root, "landing-page"));
  writeFileSync(join(root, "landing-page", "package.json"), JSON.stringify({
    private: true,
    scripts: { test: 'node -e "console.log(\'landing ran\')"' },
  }));
  const run = verify(root, "--archive", "fixture with no lockfile");
  const installExit = /\| install \|.*\| failed \| ([1-9]\d*) \|/.exec(run.report)?.[1];
  assert.ok(installExit, run.report);
  assert.equal(run.code, Number(installExit));
  assert.match(run.report, /\| runner \|.*\| passed \| 0 \|/);
  assert.match(run.report, /\| lint \| npm run lint \| blocked \| — \|.*install/);
  assert.match(run.report, /\| typecheck \|.*\| blocked \| — \|.*install/);
  assert.match(run.report, /\| landing \|.*\| passed \| 0 \|/);
  assert.match(readFileSync(join(run.folder, "logs", "landing.log"), "utf8"), /landing ran/);
});

test("focused checks use distinct evidence folders and report Git worktree status", (t) => {
  const root = fixture(t, { typecheck: "node --version" });
  const git = (...args) => {
    const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  git("init");
  const paths = ["package.json", ".gitignore", "scripts/verify.mjs"];
  git("add", ...paths);
  git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid",
    "-c", "commit.gpgsign=false", "commit", "--only", "-m", "Fixture", ...paths);
  const revision = git("rev-parse", "HEAD");
  const clean = verify(root, "typecheck");
  assert.equal(clean.code, 0, clean.report);
  assert.match(clean.report, /working tree was clean/i);
  writeFileSync(join(root, "work-in-progress.txt"), "local changes");
  const run = verify(root, "typecheck");
  assert.equal(run.code, 0, run.report);
  assert.notEqual(run.folder, clean.folder);
  assert.ok(run.report.includes(revision));
  assert.match(run.report, /dirty/i);
  assert.match(readFileSync(join(run.folder, "git-status.txt"), "utf8"), /\?\? work-in-progress\.txt/);
  assert.match(run.report, /\| typecheck \|.*\| passed \| 0 \|/);
  assert.doesNotMatch(run.report, /npm ci|npm run build/);
});

test("an archive without provenance records a blocked run", (t) => {
  const root = fixture(t, { typecheck: "node --version" });
  const run = verify(root, "typecheck");
  assert.notEqual(run.code, 0, run.report);
  assert.match(run.report, /--archive/);
  assert.match(run.report, /\| typecheck \|.*\| blocked \| — \|/);
  assert.deepEqual(readdirSync(join(run.folder, "logs")), []);
});
