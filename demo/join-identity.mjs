import { once } from "node:events";
import { rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TestNetworkNoAppView } from "@atproto/dev-env";

const pds = "http://127.0.0.1:2583";
const ready = join(tmpdir(), "cells-join-admin-did");

async function seed(name) {
  const response = await fetch(`${pds}/xrpc/com.atproto.server.createAccount`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      handle: `${name}.test`,
      email: `${name}@example.test`,
      password: `cells-demo-${name}`,
    }),
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Could not seed ${name} on the local PDS (HTTP ${response.status})`);
  const { did } = await response.json();
  if (typeof did !== "string" || !/^did:plc:[a-z2-7]{24}$/.test(did)) {
    throw new Error(`The local PDS did not return a valid DID for ${name}`);
  }
  return did;
}

async function serve() {
  await rm(ready, { force: true });
  const network = await TestNetworkNoAppView.create({
    plc: { port: 2582 },
    pds: {
      port: 2583,
      hostname: "localhost",
      serviceHandleDomains: [".test"],
      bskyAppViewUrl: undefined,
      bskyAppViewDid: undefined,
      modServiceUrl: undefined,
      modServiceDid: undefined,
      homeUrl: undefined,
      supportUrl: undefined,
      privacyPolicyUrl: undefined,
      termsOfServiceUrl: undefined,
    },
  });
  try {
    const matt = await seed("matt");
    await seed("bryan");
    await writeFile(ready + ".tmp", matt + "\n", { mode: 0o600 });
    await rename(ready + ".tmp", ready);
    await once(process, "SIGTERM");
  } finally {
    await network.close();
  }
}

try {
  await serve();
} catch {
  console.error("Could not run the local join identities. Check that the PDS and PLC ports are free and reset the demo if startup failed.");
  process.exitCode = 1;
}
