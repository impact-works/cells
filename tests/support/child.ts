import { on } from "node:events";
import { commandSchema, querySchema, publishViewSchema, Unavailable, type Command, type Query, type ReadModel, type PublishView, type PublishViewResult } from "@cells/application";
import { atprotoConfigFromEnv } from "../../packages/local/src/atproto.js";
import { openCells } from "@cells/local";
import { fixtureWriteFetch, organization, roomsPath } from "./public-repo.js";

export type Request = { execute: Command } | { query: Query } | { publish: PublishView };
export type Reply =
  | { result: { id: string } | ReadModel | PublishViewResult }
  | { error: "unavailable" | "request failed" };

const [storage, accountId, file] = process.argv.slice(2);
if (!process.send || !accountId || (storage !== "atproto" && !(storage === "file" && file))) {
  throw new Error("Expected storage, Account and IPC channel");
}

const fake = process.env.CELLS_TEST_PUBLIC_REPO && JSON.parse(process.env.CELLS_TEST_PUBLIC_REPO);
const fixture = fake ? {
  preconfiguredOrganization: organization,
  publishing: { path: roomsPath, destination: fake.destination, writeFetch: fixtureWriteFetch(fake.writeToken) },
} : undefined;
const requests = on(process, "message", { close: ["disconnect"] });
const cells = await (storage === "atproto"
  ? openCells({ atproto: atprotoConfigFromEnv(), accountId })
  : openCells({ file, accountId, ...fixture }));
try {
  for await (const [request] of requests) {
    let reply: Reply;
    try {
      if (typeof request !== "object" || request === null) throw new Error("Invalid request");
      reply = {
        result: "execute" in request
          ? await cells.execute(commandSchema.parse(request.execute))
          : "publish" in request
            ? await cells.publishView(publishViewSchema.parse(request.publish))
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
