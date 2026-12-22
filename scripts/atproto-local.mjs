import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

if (!process.env.PA_SCRATCH_JOB || !process.argv[2]) {
  throw new Error("Run in managed scratch with the built reference atproto checkout as the first argument");
}

process.env.LOG_ENABLED = "0";
const upstream = resolve(process.argv[2], "packages/dev-env/dist/index.js");
const { TestNetworkNoAppView } = await import(pathToFileURL(upstream));

async function post(pds, method, body, token) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const reply = await fetch(new URL(`/xrpc/${method}`, pds), {
    method: "POST", headers, body: JSON.stringify(body),
    redirect: "error", signal: AbortSignal.timeout(20_000),
  });
  if (!reply.ok) {
    await reply.body?.cancel();
    throw new Error(`Disposable PDS bootstrap failed on ${method} (HTTP ${reply.status})`);
  }
  return reply.json();
}

await using network = await TestNetworkNoAppView.create();
const pds = network.pds.url;
const account = (name) => post(pds, "com.atproto.server.createAccount", {
  handle: `${name}.test`,
  email: `${name}@example.test`,
  password: randomBytes(24).toString("hex"),
});
const owner = await account("colleen");
const unrelated = await account("matt");
const { space } = await post(pds, "com.atproto.space.createSpace", {
  spaceType: "com.example.private",
  skey: "cells-iteration",
  policy: { $type: "com.atproto.personalspace.policy" },
}, owner.accessJwt);

if (typeof owner.did !== "string" || typeof owner.accessJwt !== "string"
    || typeof unrelated.accessJwt !== "string" || typeof space !== "string") {
  throw new Error("Incomplete response from the disposable PDS");
}

console.log("Started one disposable reference PDS and created one personal Space.");
const child = spawn("npm", ["run", "test:atproto"], {
  stdio: "inherit",
  env: {
    ...process.env,
    CELLS_ATPROTO_PDS: pds,
    CELLS_ATPROTO_SPACE: space,
    CELLS_ATPROTO_REPO: owner.did,
    CELLS_ATPROTO_ACCESS_TOKEN: owner.accessJwt,
    CELLS_ATPROTO_UNRELATED_TOKEN: unrelated.accessJwt,
  },
});
const [code] = await once(child, "exit");
process.exitCode = code ?? 1;
