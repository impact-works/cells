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
  const handle = name + ".test";
  // A persisted identity keeps its password across service restarts.
  const existing = await fetch(pdsUrl + "/xrpc/com.atproto.identity.resolveHandle?handle=" + handle);
  if (existing.ok) return (await existing.json()).did;
  if (existing.status !== 400 || (await existing.json()).error !== "HandleNotFound") throw Error("Could not resolve " + name);
  const response = await fetch(pdsUrl + "/xrpc/com.atproto.server.createAccount", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ handle, email: name + "@example.test", password: "test" }),
  });
  if (!response.ok) throw Error("Could not seed " + name);
  return (await response.json()).did;
};

async function seedAdmin(pds) {
  const accounts = pds.ctx.accountManager;
  const existing = await accounts.getAccount("admin.test");
  if (existing) return existing.did;
  // The PDS reserves "admin" at signup. Assign it with the same operation
  // as com.atproto.admin.updateAccountHandle on this fictional PDS.
  const did = await seed("cells-operator");
  await accounts.updateHandle(did, "admin.test", { allowAnyValid: true });
  return did;
}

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

async function readOnlyDirectory(plc) {
  const server = createServer(async (req, res) => {
    const path = req.url.replaceAll("%3A", ":");
    if (req.method !== "GET" || !/^\/did:plc:[a-z2-7]{24}$/.test(path)) return res.writeHead(404).end();
    try {
      const result = await fetch(plc.url + path, { redirect: "error", signal: AbortSignal.timeout(5000) });
      const body = Buffer.from(await result.arrayBuffer());
      res.writeHead(result.status, { "Content-Type": result.headers.get("content-type") ?? "application/json" }).end(body);
    } catch { res.writeHead(502).end(); }
  });
  server.listen(2585, process.env.CELLS_LOCAL_PLC_BIND ?? "127.0.0.1");
  await once(server, "listening");
  return server;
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
  const resolver = await readOnlyDirectory(plc);
  const pds = await TestPds.create({
    ...JSON.parse(await readFile(file, "utf8")),
    port: 2583, hostname: "localhost", serviceHandleDomains: [".test"], didPlcUrl: plcUrl,
    dataDirectory: root, blobstoreDiskLocation: join(root, "blobs"),
    bskyAppViewUrl: undefined, bskyAppViewDid: undefined, modServiceUrl: undefined, modServiceDid: undefined,
    homeUrl: undefined, supportUrl: undefined, privacyPolicyUrl: undefined, termsOfServiceUrl: undefined,
  });
  mockNetworkUtilities(pds);
  const admin = await seedAdmin(pds);
  await seed("bryan");
  await seed("nina");
  await writeFile(ready, admin + "\n", { mode: 0o600 });
  await once(process, "SIGTERM");
  await rm(ready, { force: true });
  await pds.close();
  resolver.close();
  proxy.close();
  await plc.close();
}
run().catch(error => { console.error("Identity service failed", error.name, error.code); process.exit(1); });
