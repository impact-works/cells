import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { openCells } from "./index.js";
import { createMcpServer } from "@cells/mcp";
import { reportFailure } from "./diagnostics.js";

export async function runStdio(open: () => ReturnType<typeof openCells>) {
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
