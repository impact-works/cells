import { writeFile } from "node:fs/promises";
import { TestNetworkNoAppView } from "@atproto/dev-env";

// This disposable PDS and PLC share Group Host's network namespace.
// Neither port is published to the laptop.
const network = await TestNetworkNoAppView.create({
  plc: { port: 2582 },
  pds: { port: 2583, hostname: "localhost" },
});
await writeFile("/tmp/ready", "");
process.once("SIGTERM", () => network.close());
