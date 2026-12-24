import { openCells } from "@cells/local";
import { runHttp } from "../../packages/local/src/http.js";
import { runStdio } from "../../packages/local/src/stdio.js";
import { childOptions } from "./public-repo.js";

const [file, accountId, port] = process.argv.slice(2) as [string, string, string?];
const open = (location = file) => openCells({ file: location, ...childOptions(accountId) });
if (port === undefined) await runStdio(open);
else await runHttp(file, port, open);
