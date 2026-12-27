import { approval } from "@cells/application/review";
import assert from "node:assert/strict";
import { setTimeout } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import type { Cells } from "@cells/application";
import { roomsPath, roomCollection } from "./public-repo.js";

const { organizationId, databaseId, tableId } = roomsPath;
export const bindings = (destination = { origin: "http://127.0.0.1:7890", repo: "did:plc:abcdefghijklmnopqrstuvwx", collection: roomCollection }) =>
  ({ path: roomsPath, destination });

export async function rooms(cells: Cells) {
  await cells.execute({ type: "CreateDatabase", organizationId, id: databaseId, name: "606 Arts Space" });
  await cells.execute({ type: "CreateTable", organizationId, databaseId, id: tableId, name: "Rooms" });
  return {
    cells,
    add: (name: string) => cells.execute({ type: "AddRecord", ...roomsPath, id: randomUUID(), name }),
    async edit(recordId: string, value: string) {
      const view = await cells.query({ type: "OpenTable", ...roomsPath });
      assert.equal(view.type, "OpenTable");
      await cells.execute({ type: "EditCell", ...roomsPath, id: randomUUID(),
        recordId, fieldId: view.fields[0]!.id, value });
    },
    async preview() {
      const preview = await cells.query({ type: "PreviewPublication", ...roomsPath });
      assert.equal(preview.type, "PreviewPublication", "An administrator can review the configured View");
      return preview;
    },
    async status() {
      const status = await cells.query({ type: "GetPublicationStatus", ...roomsPath });
      assert.equal(status.type, "GetPublicationStatus");
      return status;
    },
  };
}

export async function approve(f: Awaited<ReturnType<typeof rooms>>) {
  const command = approval(await f.preview());
  assert.equal((await f.cells.publishView(command)).type, "ViewMadePublic");
  return command;
}

export async function waitFor(predicate: () => Promise<boolean>) {
  for (let count = 0; count < 160; ++count) {
    if (await predicate()) return;
    await setTimeout(25);
  }
  assert.fail("Publication did not reach the expected state");
}
