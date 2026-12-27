import { openCells } from "@cells/host";
import { runHttp } from "@cells/host/http";
import { runStdio } from "@cells/host/stdio";
import { childOptions } from "@cells/publishing/testing";

const [file, accountId, port] = process.argv.slice(2) as [string, string, string?];
const open = (location = file) => openCells({ file: location, ...childOptions(accountId) });
if (port === undefined) await runStdio(open);
else await runHttp(file, port, open);
