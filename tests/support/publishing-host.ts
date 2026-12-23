import { openCells } from "@cells/local";
import { runHttp } from "../../packages/local/src/http.js";
import { runStdio } from "../../packages/local/src/stdio.js";
import { fixtureWriteFetch, organization, roomsPath } from "./public-repo.js";

const destination = JSON.parse(process.env.CELLS_TEST_DESTINATION!);
const writeToken = process.env.CELLS_TEST_WRITE_TOKEN!;
const [file, accountId, port] = process.argv.slice(2) as [string, string, string?];
const publishing = accountId === organization.accountId ? {
  preconfiguredOrganization: organization,
  publishing: { path: roomsPath, destination, writeFetch: fixtureWriteFetch(writeToken) },
} : undefined;
const open = (location = file) => openCells({ file: location, accountId, ...publishing });
if (port === undefined) await runStdio(open);
else await runHttp(file, port, open);
