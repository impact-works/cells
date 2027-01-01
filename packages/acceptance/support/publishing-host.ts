import { createServer } from "node:http";
import { once } from "node:events";
import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";
import { createMcpServer } from "@cells/mcp";
import { reportFailure } from "../../host/src/diagnostics.js";
import { mcpTransport } from "../../host/src/connector.js";
import { openCells } from "@cells/host";
import { runHttp } from "@cells/host/http";
import { childOptions } from "@cells/publishing/testing";

const [file, accountId, port] = process.argv.slice(2) as [string, string, string];
const open = (location = file) => openCells({ file: location, ...childOptions(accountId) });

// Table and publication fixtures supply an Account, as they do in the browser.
async function serveMcp() {
  const cells = await open();
  const app = createMcpExpressApp();
  const server = createServer(app).listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No loopback address");
  const origin = "http://127.0.0.1:" + address.port;
  const transport = mcpTransport(origin, token => token && token === process.env.CELLS_TEST_BEARER
    ? { id: accountId, open: () => createMcpServer(cells, reportFailure) } : undefined);
  app.all("/mcp", transport.handle);
  console.log("Cells is listening at " + origin);
  await once(process, "SIGTERM");
  server.close();
  server.closeAllConnections();
  await transport.close();
  await cells.close();
}
if (port === "mcp") {
  try { await serveMcp(); }
  catch (error) { reportFailure("MCP", "startup", error); process.exitCode = 1; }
} else await runHttp(file, port, open);
