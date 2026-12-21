import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { openCells } from "./index.js";
import { createMcpServer } from "./mcp.js";

const [file = "cells.sqlite", accountId = "colleen"] = process.argv.slice(2);

try {
  const cells = await openCells({ file, accountId });
  try {
    const server = createMcpServer(cells);
    const closed = new Promise<void>((resolve) => {
      process.stdin.once("end", resolve);
      server.server.onclose = resolve;
    });
    server.server.onerror = () => console.error("Cells MCP transport error");

    try {
      await server.connect(new StdioServerTransport());
      await closed;
    } finally {
      await server.close();
    }
  } finally {
    await cells.close();
  }
} catch {
  console.error("Cells MCP server failed");
  process.exitCode = 1;
}
