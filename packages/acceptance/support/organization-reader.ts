import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { inspectOrganization } from "@cells/application";
import { openGroupHost } from "@cells/host";
import { openAtprotoStreamStore } from "@cells/storage/atproto";

const { atproto } = await openGroupHost(process.argv[2]!);
let refused = false;
const store = openAtprotoStreamStore({
  ...atproto,
  async authenticatedFetch(input, init) {
    const response = await atproto.authenticatedFetch(input, init);
    if (response.status === 403 && response.url.endsWith("/com.atproto.space.applyWrites")) refused = true;
    return response;
  },
});
const result = await inspectOrganization(store);
const id = randomUUID();
await assert.rejects(store.append("Organization-" + id, 0n, {
  type: "OrganizationCreated", data: { id, name: "Must fail", accountId: randomUUID() },
}));
assert.ok(refused, "The host must explicitly refuse a read-only write");
console.log(JSON.stringify(result));
