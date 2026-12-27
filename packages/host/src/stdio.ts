import { resolve } from "node:path";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { openLocalCells } from "./index.js";
import { createMcpServer } from "@cells/mcp";
import { reportFailure } from "./diagnostics.js";

export async function runStdio(open: () => ReturnType<typeof openLocalCells>) {
  const cells = await open();
  try {
    const server = createMcpServer(cells, reportFailure);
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
}

if (import.meta.main ?? import.meta.filename === resolve(process.argv[1] ?? "")) {
  const [file = "cells.sqlite", accountId = "colleen"] = process.argv.slice(2);
  try {
    await runStdio(() => openLocalCells(file, accountId));
  } catch (error) {
    reportFailure("MCP", "startup", error);
    process.exitCode = 1;
  }
}
