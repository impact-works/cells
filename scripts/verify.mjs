import { spawn, spawnSync } from "node:child_process";
import {
  appendFileSync, closeSync, copyFileSync, existsSync, mkdirSync, mkdtempSync,
  openSync, readFileSync, readdirSync, realpathSync, renameSync, writeFileSync,
} from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const root = realpathSync(fileURLToPath(new URL("..", import.meta.url)));
const npmPath = process.env.npm_execpath;

function npm(id, args, needs = []) {
  return { id, command: "npm", args, needs };
}

const install = npm("install", ["ci"]);
const groups = {
  runner: [{ id: "runner", command: "node", args: ["--test", "scripts/verify.test.mjs"] }],
  typecheck: [npm("typecheck", ["run", "typecheck"])],
  unit: [npm("unit", ["run", "unit"])],
  scenarios: [
    npm("direct-memory", ["test"]),
    npm("direct-file", ["run", "test:direct:file"]),
    npm("mcp", ["run", "test:mcp"]),
  ],
  build: [npm("build", ["run", "build"])],
  browser: [
    {
      id: "browser-version",
      command: "node",
      args: ["--input-type=module", "-e", [
        'import { chromium } from "playwright";',
        "const browser = await chromium.launch({ executablePath: process.env.CELLS_CHROMIUM_EXECUTABLE });",
        "try { console.log('Chromium ' + browser.version()); } finally { await browser.close(); }",
      ].join("\n")],
    },
    npm("browser-scenarios", ["run", "test:browser:scenarios"], ["build", "browser-version"]),
    npm("browser-unit", ["run", "test:browser:unit"], ["build", "browser-version"]),
  ],
  landing: [npm("landing", ["--prefix", "landing-page", "test"])],
  audit: [npm("audit", ["audit", "--json"])],
};

function selectSteps(focus) {
  if (focus === "browser") return [...groups.build, ...groups.browser];
  if (focus !== "full") return groups[focus];

  return [install, ...Object.entries(groups).flatMap(([name, steps]) => {
    if (["runner", "landing", "audit"].includes(name)) return steps;
    return steps.map((step) => ({ ...step, needs: ["install", ...(step.needs ?? [])] }));
  })];
}

function git(...args) {
  return spawnSync("git", args, { cwd: root, encoding: "utf8" });
}

function sourceProvenance(archive) {
  const top = git("rev-parse", "--show-toplevel");
  if (top.status !== 0 || realpathSync(top.stdout.replace(/\r?\n$/, "")) !== root) {
    if (archive) return { label: `Archive (supplied by caller): ${archive}` };
    return { error: "Git checkout unavailable. Supply --archive with the source archive provenance." };
  }
  if (archive) return { error: "Run without --archive in a Git checkout so verification records its revision." };

  const head = git("rev-parse", "--verify", "HEAD");
  const status = git("status", "--porcelain=v1", "--untracked-files=all");
  if (head.status !== 0 || status.status !== 0) {
    return { error: [head.stderr, status.stderr].filter(Boolean).join("\n") || "Could not read Git revision and status." };
  }
  return { label: `Git HEAD: ${head.stdout.trim()}`, status: status.stdout };
}

function markdownText(value) {
  return value.replace(/[\r\n]+/g, " ").replace(/[\\`*_\[\]<>|]/g, "\\$&");
}

function screenshots(directory) {
  return readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) return screenshots(path);
      return entry.isFile() ? [path] : [];
    })
    .sort();
}

function markdownPath(path) {
  return path.split(sep).map((part) => encodeURIComponent(part).replace(/[()]/g, (c) => c === "(" ? "%28" : "%29")).join("/");
}

function runStep(step, env, logFile, onChild) {
  const log = openSync(logFile, "w");
  const executable = step.command === "npm" && !npmPath ? "npm" : process.execPath;
  const args = step.command === "npm" && npmPath ? [npmPath, ...step.args] : step.args;
  return new Promise((done) => {
    try {
      const child = spawn(executable, args, { cwd: root, env, stdio: ["ignore", log, log] });
      let reason;
      onChild(child);
      child.on("error", (error) => {
        reason = "process error";
        appendFileSync(logFile, `${error.message}\n`);
      });
      child.on("close", (code, signal) => done({ code: code >= 0 ? code : null, signal, reason }));
    } finally {
      closeSync(log);
    }
  });
}

async function verify(focus, archive) {
  const steps = selectSteps(focus).map((step) => ({ ...step, status: "pending" }));
  const provenance = sourceProvenance(archive);
  const evidenceRoot = resolve(root, process.env.CELLS_VERIFY_EVIDENCE || ".verification");
  mkdirSync(evidenceRoot, { recursive: true });
  const started = new Date().toISOString();
  const evidence = mkdtempSync(join(evidenceRoot, `${started.replace(/[:.]/g, "-")}-`));
  const screens = join(evidence, "screens");
  mkdirSync(screens);
  mkdirSync(join(evidence, "logs"));
  if (provenance.status !== undefined) writeFileSync(join(evidence, "git-status.txt"), provenance.status);
  const guide = join(root, "docs", "visual-review.md");
  const hasGuide = existsSync(guide);
  if (hasGuide) copyFileSync(guide, join(evidence, "visual-review.md"));

  const report = join(evidence, "report.md");
  let browserVersion = steps.some((step) => step.id === "browser-version") ? "unavailable" : "outside this focus";
  let result = "in progress";
  let activeChild;
  let interrupted;

  function writeReport() {
    const lines = ["# Cells verification", "",
      `- Started: ${started}`,
      `- Focus: ${focus}`,
      `- Source: ${markdownText(provenance.label ?? provenance.error)}`,
      `- Node: ${process.version}`,
      `- Browser: ${markdownText(browserVersion)}`,
      `- Result: ${result}`,
    ];
    if (provenance.status !== undefined) {
      lines.push(provenance.status
        ? "- Working tree was dirty at startup. Results include local changes and cannot be attributed to HEAD alone. [Git status](git-status.txt)"
        : "- Working tree was clean at startup. [Git status](git-status.txt)");
    }

    const rows = steps.map((step) => {
      const command = step.id === "browser-version"
        ? "node (Playwright Chromium version probe)"
        : [step.command, ...step.args].join(" ");
      const logLink = step.log ? `[Raw log](logs/${step.id}.log)` : "—";
      const detail = [logLink, step.reason, step.signal].filter(Boolean).join(" · ");
      return `| ${step.id} | ${command} | ${step.status} | ${step.code ?? "—"} | ${detail} |`;
    });
    const captures = screenshots(screens).map((path) => {
      const name = relative(screens, path);
      return `- [${markdownText(name)}](screens/${markdownPath(name)})`;
    });
    lines.push("", "| Check | Command | Outcome | Exit code | Evidence |",
      "| --- | --- | --- | --- | --- |", ...rows, "", "## Screenshots", "",
      hasGuide ? "[Screens directory](screens/) · [Visual review guide](visual-review.md)" : "[Screens directory](screens/)",
      "", ...(captures.length ? captures : ["No captures recorded at this checkpoint."]), "");

    const next = report + ".tmp";
    writeFileSync(next, lines.join("\n"));
    renameSync(next, report);
  }

  function interrupt(signal) {
    interrupted ??= signal;
    activeChild?.kill(signal);
  }
  const onInterrupt = () => interrupt("SIGINT");
  const onTerminate = () => interrupt("SIGTERM");
  process.on("SIGINT", onInterrupt);
  process.on("SIGTERM", onTerminate);

  try {
    writeReport();
    console.log(`Evidence: ${report}`);
    let exitCode = provenance.error ? 1 : 0;
    for (const step of steps) {
      const unmet = (step.needs ?? []).find((id) => steps.find((candidate) => candidate.id === id).status !== "passed");
      if (interrupted || provenance.error || unmet) {
        step.status = "blocked";
        step.reason = interrupted ?? (provenance.error ? "source provenance unavailable" : `requires ${unmet}`);
        continue;
      }

      step.status = "running";
      step.log = join(evidence, "logs", `${step.id}.log`);
      writeFileSync(step.log, "");
      writeReport();
      console.log(`Running ${step.id}`);
      Object.assign(step, await runStep(step, { ...process.env, CELLS_SCREENSHOTS: screens }, step.log, (child) => {
        activeChild = child;
      }));
      activeChild = undefined;
      step.status = step.code === 0 ? "passed" : "failed";
      if (step.status === "failed" && exitCode === 0) exitCode = step.code ?? 1;
      if (step.id === "browser-version") {
        browserVersion = readFileSync(step.log, "utf8").match(/^Chromium .+$/m)?.[0] ?? browserVersion;
      }
      writeReport();
      console.log(`${step.id}: ${step.status} (${step.code ?? step.signal ?? step.reason})`);
    }
    if (interrupted) exitCode = interrupted === "SIGINT" ? 130 : 143;
    result = exitCode === 0 ? "passed (exit 0)" : interrupted
      ? `interrupted by ${interrupted} (exit ${exitCode})`
      : `failed (exit ${exitCode})`;
    writeReport();
    console.log(`Verification ${result}. See ${report}`);
    return exitCode;
  } finally {
    process.off("SIGINT", onInterrupt);
    process.off("SIGTERM", onTerminate);
  }
}

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { archive: { type: "string" }, help: { type: "boolean" } },
});
const [focus = "full"] = positionals;
if (values.help) {
  console.log(`Usage: npm run verify -- [full|${Object.keys(groups).join("|")}] [--archive <provenance>]`);
} else if (positionals.length > 1 || (focus !== "full" && !Object.hasOwn(groups, focus))) {
  console.error("Choose one verification focus. Run npm run verify -- --help for usage.");
  process.exitCode = 2;
} else {
  process.exitCode = await verify(focus, values.archive?.trim());
}
