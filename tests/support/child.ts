import { on } from "node:events";
import { commandSchema, querySchema, Unavailable, type Command, type Query, type ReadModel } from "@cells/application";
import { atprotoConfigFromEnv } from "../../packages/local/src/atproto.js";
import { openCells } from "@cells/local";

export type Request = { execute: Command } | { query: Query };
export type Reply =
  | { result: { id: string } | ReadModel }
  | { error: "unavailable" | "request failed" };

const [storage, accountId, file] = process.argv.slice(2);
if (!process.send || !accountId || (storage !== "atproto" && !(storage === "file" && file))) {
  throw new Error("Expected storage, Account and IPC channel");
}

const requests = on(process, "message", { close: ["disconnect"] });
const cells = await (storage === "atproto"
  ? openCells({ atproto: atprotoConfigFromEnv(), accountId })
  : openCells({ file, accountId }));
try {
  for await (const [request] of requests) {
    let reply: Reply;
    try {
      if (typeof request !== "object" || request === null) throw new Error("Invalid request");
      reply = {
        result: "execute" in request
          ? await cells.execute(commandSchema.parse(request.execute))
          : await cells.query(querySchema.parse("query" in request ? request.query : undefined)),
      };
    } catch (error) {
      reply = { error: error instanceof Unavailable ? "unavailable" : "request failed" };
    }
    process.send(reply);
  }
} finally {
  await cells.close();
}
