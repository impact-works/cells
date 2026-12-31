// A local, fictional network. TestPlc uses an in-memory database, so retain
// accepted signed operations and replay them before opening the PDS.
import { once } from "node:events";
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { readFile, writeFile, mkdir, rm, appendFile } from "node:fs/promises";
import { join } from "node:path";
import { TestPlc, TestPds, mockNetworkUtilities } from "@atproto/dev-env";

const root = process.env.CELLS_IDENTITY_DIR ?? "/data";
const ready = "/tmp/cells-development-ready";
const log = join(root, "operations.jsonl");
const plcUrl = "http://127.0.0.1:2582";
const pdsUrl = "http://127.0.0.1:2583";
const seed = async (name) => {
  const credentials = { identifier: name + ".test", password: "cells-local-" + name };
  const call = (method, body) => fetch(pdsUrl + "/xrpc/com.atproto.server." + method, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  let response = await call("createSession", credentials);
  if (!response.ok) response = await call("createAccount", {
    handle: credentials.identifier, email: name + "@example.test", password: credentials.password,
  });
  if (!response.ok) throw Error("Could not seed " + name);
  return (await response.json()).did;
};

async function directory(plc) {
  await appendFile(log, "", { mode: 0o600 });
  const forward = (path, body) => fetch(plc.url + path, body === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json" }, body,
  });
  for (const line of (await readFile(log, "utf8")).split("\n").filter(Boolean)) {
    const { path, body } = JSON.parse(line);
    if (!(await forward(path, body)).ok) throw Error("Cannot restore local PLC");
  }
  const proxy = createServer(async (req, res) => {
    try {
      const path = req.url.replaceAll("%3A", ":");
      if (!/^\/(?:did:plc:[a-z2-7]{24}|export)(?:[/?].*)?$/.test(path) ||
          !["GET", "POST"].includes(req.method)) return res.writeHead(404).end();
      let body;
      if (req.method === "POST") {
        body = "";
        for await (const chunk of req) body += chunk;
      }
      let result = await forward(path, body);
      if (body !== undefined && result.ok) {
        await appendFile(log, JSON.stringify({ path, body }) + "\n", { flush: true });
      }
      // Only explicitly enabled external sign-in may resolve an unknown PLC
      // identity. Never forward a write or a local operation log.
      if (process.env.CELLS_JOIN_OAUTH === "1" && result.status === 404 && body === undefined &&
          /^\/did:plc:[a-z2-7]{24}$/.test(path)) {
        result = await fetch("https://plc.directory" + path, { redirect: "error", signal: AbortSignal.timeout(8000) });
      }
      res.writeHead(result.status, { "Content-Type": result.headers.get("content-type") ?? "application/json" });
      res.end(Buffer.from(await result.arrayBuffer()));
    } catch { res.writeHead(502).end(); }
  });
  proxy.listen(2582, "127.0.0.1");
  await once(proxy, "listening");
  return proxy;
}

async function run() {
  await rm(ready, { force: true });
  await mkdir(root, { recursive: true, mode: 0o700 });
  const file = join(root, "keys.json");
  try {
    await writeFile(file, JSON.stringify({
      plcRotationKeyK256PrivateKeyHex: randomBytes(32).toString("hex"),
      adminPassword: randomBytes(24).toString("hex"), jwtSecret: randomBytes(32).toString("hex"),
    }), { flag: "wx", mode: 0o600 });
  } catch (error) { if (error.code !== "EEXIST") throw error; }
  const plc = await TestPlc.create({});
  const proxy = await directory(plc);
  const pds = await TestPds.create({
    ...JSON.parse(await readFile(file, "utf8")),
    port: 2583, hostname: "localhost", serviceHandleDomains: [".test"], didPlcUrl: plcUrl,
    dataDirectory: root, blobstoreDiskLocation: join(root, "blobs"),
    bskyAppViewUrl: undefined, bskyAppViewDid: undefined, modServiceUrl: undefined, modServiceDid: undefined,
    homeUrl: undefined, supportUrl: undefined, privacyPolicyUrl: undefined, termsOfServiceUrl: undefined,
  });
  mockNetworkUtilities(pds);
  const matt = await seed("matt");
  await seed("bryan");
  await seed("nina");
  await writeFile(ready, matt + "\n", { mode: 0o600 });
  await once(process, "SIGTERM");
  await rm(ready, { force: true });
  await pds.close();
  proxy.close();
  await plc.close();
}
run().catch(error => { console.error("Identity service failed", error.name, error.code); process.exit(1); });
