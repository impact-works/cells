import { Unavailable } from "@cells/application";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

export type ReportFailure = (transport: "MCP", operation: string, error: unknown) => void;

// The SDK sends validation messages to clients. Zod's default strict-object
// message includes unrecognized keys supplied by the caller.
export const toolInputOptions = { error: "Invalid tool arguments" };

export function createReply(reportFailure: ReportFailure, publicMessage: (error: unknown) => string | undefined) {
  return async function reply(operation: string, run: () => Promise<Record<string, unknown>>): Promise<CallToolResult> {
    try {
      const result = await run();
      return { structuredContent: result, content: [{ type: "text", text: JSON.stringify(result) }] };
    } catch (error) {
      const message = error instanceof Unavailable ? "Unavailable" : publicMessage(error);
      if (message === undefined) reportFailure("MCP", operation, error);
      return { isError: true, content: [{ type: "text", text: message ?? "Cells request failed" }] };
    }
  };
}
