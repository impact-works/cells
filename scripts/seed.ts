import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { approval } from "@cells/application/review";
import { Unavailable } from "@cells/application";
import { installation } from "../packages/host/src/installation.js";
import { operatorHandle } from "../packages/host/src/local.js";
import { createJoinAccounts, submitToLocalInbox, verifyLocalCredentials } from "../packages/host/src/identity.js";
import { StartupError } from "../packages/host/src/http.js";
import { proofOf } from "../packages/host/src/personal-proof.js";

const email = "clara@example.test";
const password = "test";
let step = "opening the installation";

async function seed() {
  let link = "";
  await using app = await installation(async message => {
    link = message.text.split("\n")[2]!;
    return submitToLocalInbox(message);
  });
  const file = join(app.root, "seed.json");
  const accounts = createJoinAccounts(app.identity);
  const operator = await verifyLocalCredentials(operatorHandle, password);
  if (operator.did !== app.operatorDid) throw new StartupError("Seed requires the local System operator. Run env -u CELLS_SYSTEM_OPERATOR_DID npm run seed.");
  const invitations = app.identity.forPrincipal(operator);
  type Path = { organizationId: string; databaseId: string; tableId: string };
  const progress = await readFile(file, "utf8").then(text => JSON.parse(text) as { step?: string; path?: Path },
    (error: NodeJS.ErrnoException) => { if (error.code !== "ENOENT") throw error; return undefined; });
  async function begin(action: string) {
    step = action;
    await writeFile(file, JSON.stringify({ step }), { mode: 0o600, flush: true });
  }
  if (progress?.step) throw new StartupError(`Seed interrupted while ${progress.step}. Check local data before resetting.`);
  step = "signing in the System operator";
  await app.identity.signIn(operator.did);
  if (!progress) {
    await begin("inviting Nina");
    if ((await invitations.createSystemInvitation("nina-invite@example.test")).emailStatus !== "Sent") throw new Unavailable();
    await begin("joining Bryan");
    const bryan = await verifyLocalCredentials("bryan.test", password);
    await invitations.createSystemInvitation("bryan@example.test");
    await app.identity.acceptSystemInvitation(link, bryan.did);
    await begin("joining Clara");
    await invitations.createSystemInvitation(email);
    // An isolated test installation can share the local development PDS.
    const existing = await verifyLocalCredentials(email, password).catch(error => {
      if (!(error instanceof Unavailable)) throw error;
    });
    if (existing) await app.identity.acceptSystemInvitation(link, existing.did);
    else await accounts.acceptSystemInvitation(link, password);
  }
  const clara = await accounts.signIn(email, password);
  const cells = app.workspace.forAccount(clara, proofOf(clara));
  let path = progress?.path;
  if (!progress) {
    const organizationId = randomUUID();
    const databaseId = randomUUID();
    await begin("creating Wildflower");
    await cells.execute({ type: "CreateOrganization", name: "Wildflower", id: organizationId });
    await begin("creating Wildflower Ski Days");
    await cells.execute({ type: "CreateDatabase", organizationId, name: "Wildflower Ski Days", id: databaseId });
    for (const [name, names] of Object.entries({
      Kids: ["Kit", "Frankie", "Jules", "Hana", "Remy"],
      "Bus stops": ["Library", "Station", "Park", "School"],
      Hills: ["Pine Ridge", "Cedar Peak", "Snowcap"],
    })) {
      const tableId = randomUUID();
      await begin("creating " + name);
      await cells.execute({ type: "CreateTable", organizationId, databaseId, name, id: tableId });
      for (const value of names) {
        await begin(`adding ${value} to ${name}`);
        await cells.execute({ type: "AddRecord", organizationId, databaseId, tableId, id: randomUUID(), name: value });
      }
      if (name === "Hills") path = { organizationId, databaseId, tableId };
    }
    await begin("approving Hills");
    const preview = await cells.query({ type: "PreviewPublication", ...path! });
    if (preview.type !== "PreviewPublication" || preview.recordCount !== 3 ||
        (await cells.publishView(approval(preview))).type !== "ViewMadePublic") throw new Unavailable();
    await writeFile(file, JSON.stringify({ path }), { flush: true });
  }
  step = "checking the Hills publication";
  if (!path) throw new Unavailable();
  for (let attempt = 0; attempt < 60; attempt++) {
    const status = await cells.query({ type: "GetPublicationStatus", ...path });
    if (status.type !== "GetPublicationStatus" || status.blocked) throw new Unavailable();
    if (status.phase === "Published" && status.url) {
      const view = await app.workspace.readPublic(new URL(status.url).pathname);
      if (view.name !== "Hills" || view.publisher !== "Wildflower") throw new Unavailable();
      console.log("Hills is available at " + status.url);
      return;
    }
    await delay(250);
  }
  throw new StartupError("Hills is still pending. Check the services and run npm run seed again.");
}

try { await seed(); }
catch (error) {
  console.error(error instanceof StartupError ? error.message : `Seed failed while ${step}. Check your development services.`);
  process.exitCode = 1;
}
