import { openAtprotoEventStore } from "emmett-atproto";
import { openGroupHost } from "../../packages/local/src/group-host.js";

const [configPath, stream] = process.argv.slice(2);
if (!configPath || !stream) throw new Error("Expected a Group Host config and stream");

const { atproto, publicFetch } = await openGroupHost(configPath);
const store = openAtprotoEventStore(atproto);
await store.appendToStream(stream, [{ type: "RecordAdded", data: { privateMarker: "fictional-private-tenant", attempt: "after restart" } }],
  { expectedStreamVersion: 1n });
const response = await publicFetch(new URL("/xrpc/com.atproto.repo.createRecord", atproto.pds), {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ repo: atproto.repo, collection: "test.nclt.room", rkey: "after-restart",
    record: { $type: "test.nclt.room", name: "Wood studio" }, validate: false }),
});
if (!response.ok) throw new Error(`Fresh process public write failed (${response.status})`);
const { events } = await store.readStream(stream);
process.stdout.write(JSON.stringify(events.map(({ type, data }) => ({ type, data }))));
