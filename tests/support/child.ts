import { on } from "node:events";
import { querySchema, Unavailable, type ReadModel } from "@cells/application";
import { atprotoConfigFromEnv } from "../../packages/local/src/atproto.js";
import { openCells } from "@cells/local";
import { childOptions } from "./public-repo.js";

export type Reply =
  | { result: ReadModel }
  | { error: "unavailable" | "request failed" };

const [storage, accountId, file] = process.argv.slice(2);
if (!process.send || !accountId || (storage !== "atproto" && !(storage === "file" && file))) {
  throw new Error("Expected storage, Account and IPC channel");
}

const requests = on(process, "message", { close: ["disconnect"] });
const cells = await (storage === "atproto"
  ? openCells({ atproto: atprotoConfigFromEnv(), accountId })
  : openCells({ file, ...childOptions(accountId) }));
try {
  for await (const [query] of requests) {
    let reply: Reply;
    try {
      reply = { result: await cells.query(querySchema.parse(query)) };
    } catch (error) {
      reply = { error: error instanceof Unavailable ? "unavailable" : "request failed" };
    }
    process.send(reply);
  }
} finally {
  await cells.close();
}
