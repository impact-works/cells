import { spawn, spawnSync } from "node:child_process";
import {
  appendFileSync, closeSync, copyFileSync, existsSync, mkdirSync, mkdtempSync,
  openSync, readFileSync, readdirSync, realpathSync, renameSync, writeFileSync,
} from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";

const root = realpathSync(resolve(import.meta.dirname, ".."));
const npmPath = process.env.npm_execpath;

function npm(id, args = ["run", id], needs = []) {
  return { id, command: "npm", args, needs };
}

const browserNeeds = ["build", "browser-version"];
const groups = {
  runner: [{ id: "runner", command: "node", args: ["--test", "scripts/verify.test.mjs"] }],
  lint: [npm("lint")],
  typecheck: [npm("typecheck")],
  unit: [npm("unit")],
  scenarios: [
    npm("direct-memory", ["test"]),
    npm("direct-file", ["run", "test:direct:file"]),
    npm("mcp", ["run", "test:mcp"]),
  ],
  build: [npm("build")],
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
    npm("browser-scenarios", ["run", "test:browser:scenarios"], browserNeeds),
    npm("browser-unit", ["run", "test:browser:unit"], browserNeeds),
  ],
  landing: [npm("landing", ["--prefix", "landing-page", "test"])],
  audit: [npm("audit", ["audit", "--json"])],
};

function selectSteps(focus) {
  if (focus === "browser") return [...groups.build, ...groups.browser];
  if (focus !== "full") return groups[focus];

  return [npm("install", ["ci"]), ...Object.entries(groups).flatMap(([name, steps]) => {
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
  return value.replace(/[\r\n]+/g, " ").replace(/[\\`*_[\]<>|]/g, "\\$&");
}

function screenshots(directory) {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .sort();
}

function markdownPath(path) {
  return path.split(sep).map((part) => encodeURIComponent(part).replace(/[()]/g, (c) => c === "(" ? "%28" : "%29")).join("/");
}

function runStep({ command, args, log: logFile }, env, onChild) {
  const log = openSync(logFile, "w");
  const executable = command === "npm" && !npmPath ? "npm" : process.execPath;
  if (command === "npm" && npmPath) args = [npmPath, ...args];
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
  const checks = new Map(steps.map((step) => [step.id, step]));
  const provenance = sourceProvenance(archive);
  const evidenceRoot = resolve(root, process.env.CELLS_VERIFY_EVIDENCE || ".verification");
  mkdirSync(evidenceRoot, { recursive: true });
  const started = new Date().toISOString();
  const evidence = mkdtempSync(join(evidenceRoot, `${started.replace(/[:.]/g, "-")}-`));
  const screens = join(evidence, "screens");
  mkdirSync(screens);
  mkdirSync(join(evidence, "logs"));
  if (provenance.status !== undefined) writeFileSync(join(evidence, "git-status.txt"), provenance.status);
  const guide = join(root, "docs", "development", "visual-review.md");
  const hasGuide = existsSync(guide);
  if (hasGuide) copyFileSync(guide, join(evidence, "visual-review.md"));

  const report = join(evidence, "report.md");
  let browserVersion = checks.has("browser-version") ? "unavailable" : "outside this focus";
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
  process.on("SIGINT", interrupt);
  process.on("SIGTERM", interrupt);

  const env = { ...process.env, CELLS_SCREENSHOTS: screens };
  try {
    writeReport();
    console.log(`Evidence: ${report}`);
    let exitCode = provenance.error ? 1 : 0;
    for (const step of steps) {
      const unmet = (step.needs ?? []).find((id) => checks.get(id).status !== "passed");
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
      Object.assign(step, await runStep(step, env, (child) => { activeChild = child; }));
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
    process.off("SIGINT", interrupt);
    process.off("SIGTERM", interrupt);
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
