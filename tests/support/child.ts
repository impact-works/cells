import { on } from "node:events";
import { commandSchema, querySchema, Unavailable, type Command, type Query, type ReadModel } from "@cells/application";
import { openCells } from "@cells/local";

export type Request = { execute: Command } | { query: Query };
export type Reply =
  | { result: { id: string } | ReadModel }
  | { error: "unavailable" | "request failed" };

const [file, accountId] = process.argv.slice(2);
if (!process.send || !file || !accountId) throw new Error("Expected a file, Account and IPC channel");

const requests = on(process, "message", { close: ["disconnect"] });
const cells = await openCells({ file, accountId });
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
