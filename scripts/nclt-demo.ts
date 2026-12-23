import { readFile } from "node:fs/promises";
import { openGroupCells } from "@cells/local";
import { nclt, roomCollection, roomsPath } from "../packages/local/src/nclt.js";

const [config] = process.argv.slice(2);
if (!process.env.PA_SCRATCH_JOB || !config) {
  throw new Error("Run the NCLT demo in managed scratch with the local Group Host configuration path");
}

const { organizationId, databaseId, tableId } = roomsPath;
const cells = await openGroupCells(config, { accountId: nclt.accountId, organization: nclt, path: roomsPath, collection: roomCollection });
try {
  await cells.execute({ type: "CreateDatabase", organizationId, id: databaseId, name: "606 Arts Space" });
  await cells.execute({ type: "CreateTable", organizationId, databaseId, id: tableId, name: "Rooms" });
  for (const [id, name] of [
    ["63a42e54-60de-44c7-880f-35603e8c33c1", "Metal studio"],
    ["0d445c99-727a-4b37-b568-efde1fa31dac", "Wood studio"],
    ["5b80e149-6a57-4286-82d0-b6a1c5cc797b", "Gallery"],
  ] as const) {
    await cells.execute({ type: "AddRecord", ...roomsPath, id, name });
  }
  const { origin, repo } = JSON.parse(await readFile(config, "utf8"));
  console.log(`Rooms path /organizations/${organizationId}/databases/${databaseId}/tables/${tableId}`);
  console.log(`Public reader arguments ${origin} ${repo} ${roomCollection}`);
} finally {
  await cells.close();
}
