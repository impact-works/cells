import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { openCells } from "./index.js";
import { createMcpServer } from "./mcp.js";
import { reportFailure } from "./diagnostics.js";

const [file = "cells.sqlite", accountId = "colleen"] = process.argv.slice(2);

try {
  const cells = await (process.env.CELLS_STORAGE === "atproto"
    ? openCells({ atproto: (await import("./atproto.js")).atprotoConfigFromEnv(), accountId })
    : openCells({ file, accountId }));
  try {
    const server = createMcpServer(cells);
    const closed = new Promise<void>((resolve) => {
      process.stdin.once("end", resolve);
      server.server.onclose = resolve;
    });
    server.server.onerror = (error) => reportFailure("MCP", "transport", error);

    try {
      await server.connect(new StdioServerTransport());
      await closed;
    } finally {
      await server.close();
    }
  } finally {
    await cells.close();
  }
} catch (error) {
  reportFailure("MCP", "startup", error);
  process.exitCode = 1;
}
