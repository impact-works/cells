import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { lstat, mkdir, open, rename } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { createIdentity } from "@cells/application";
import { openSQLiteJoinStore } from "@cells/storage/sqlite";
import { creationScope } from "../packages/host/src/identity-oauth.js";
import { runJoin } from "../packages/host/src/join.js";
import { submitToLocalInbox } from "../packages/host/src/identity.js";

const mode = process.argv[2] ?? "web";
const state = join(homedir(), ".cells", "organizations");
const file = join(state, "join.sqlite");
const project = mode === "test" ? "cells-008-test-" + randomUUID() : "cells-organizations";
const compose = ["compose", "-p", project, "-f", "demo/organizations.compose.yaml"];
const progress = { stdio: ["ignore", process.stderr, process.stderr] };
function docker(...args) { execFileSync("docker", [...compose, ...args], progress); }
function start() { docker("up", "--build", "--wait", "--wait-timeout", "120"); }

async function seed(administratorDid) {
  if (!/^did:plc:[a-z2-7]{24}$/.test(administratorDid)) throw Error("Missing local administrator");
  await mkdir(state, { recursive: true, mode: 0o700 });
  const info = await lstat(state);
  if (!info.isDirectory() || info.uid !== process.getuid() || (info.mode & 0o077)) throw Error("Expected private demo directory");
  await (await open(file, "a", 0o600)).close();
  const store = await openSQLiteJoinStore(file);
  try {
    const identity = createIdentity({ store, emails: store.emails, administratorDid,
      now: () => new Date(), origin: () => "http://127.0.0.1:4175", submit: submitToLocalInbox });
    const admin = identity.forPrincipal({ did: administratorDid });
    const invitations = await admin.listInvitations();
    const clara = mode === "serve-test" ? process.env.CELLS_TEST_EMAIL : "clara@example.test";
    for (const email of [clara, "bryan@example.test"]) {
      const previous = invitations.find(invitation => invitation.email === email);
      if (previous && previous.status !== "Expired" && !(previous.status === "Pending" &&
          (previous.emailStatus !== "Sent" || mode === "reissue"))) continue;
      const invitation = previous ? await admin.reissueInvitation(previous.id) : await admin.createInvitation(email);
      if (invitation.emailStatus !== "Sent") throw Error("Check the local inbox and try again.");
    }
  } finally { await store.close(); }
}

async function main() {
  if (mode === "stop") return docker("down");
  if (mode === "reset") {
    docker("down", "--volumes");
    const backup = state + "-" + randomUUID();
    try { await rename(state, backup); console.error("Previous operator files saved in " + backup); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
    return;
  }
  if (!["web", "mcp", "reissue", "serve-test", "test"].includes(mode)) throw Error("Unknown launch option");
  if (mode !== "serve-test") execFileSync("npm", ["run", "build"], progress);
  if (mode === "test") {
    try {
      start();
      docker("exec", "-T", "identity", "node", "check-organization-scope.mjs", creationScope);
      execFileSync(process.execPath, ["--import", "tsx", "--test", "packages/acceptance/organization-live.test.ts"], {
        stdio: "inherit", env: { ...process.env, CELLS_TEST_PROJECT: project },
      });
    } finally { docker("down", "--volumes"); }
    return;
  }
  let did = process.env.CELLS_SYSTEM_ADMIN_DID;
  if (mode !== "serve-test") {
    start();
    did = execFileSync("docker", [...compose, "exec", "-T", "identity", "cat", "/tmp/cells-organizations-ready"],
      { encoding: "utf8" }).trim();
  }
  await seed(did);
  process.env.CELLS_ORGANIZATIONS = "1";
  console.error("Open the test inbox at http://127.0.0.1:8025 and Cells at http://127.0.0.1:4175");
  await runJoin(file, did, mode === "web" || mode === "reissue");
}
await main();
