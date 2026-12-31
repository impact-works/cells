import { reportFailure } from "../../host/src/diagnostics.js";
import { openCells } from "@cells/host";
import { runHttp } from "@cells/host/http";
import { runStdio } from "@cells/host/stdio";
import { childOptions } from "@cells/publishing/testing";

const [file, accountId, port] = process.argv.slice(2) as [string, string, string?];
const open = (location = file) => openCells({ file: location, ...childOptions(accountId) });
if (port === undefined) {
  try { await runStdio(open); }
  catch (error) { reportFailure("MCP", "startup", error); process.exitCode = 1; }
}
else await runHttp(file, port, open);
