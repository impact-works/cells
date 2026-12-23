import { LegacyOrganizationStream } from "@cells/application";

const safeCodes = new Set([
  "EACCES", "EADDRINUSE", "ENOENT", "ENOSPC", "EPERM", "EPIPE",
  "SQLITE_BUSY", "SQLITE_CANTOPEN", "SQLITE_CORRUPT", "SQLITE_FULL", "SQLITE_IOERR",
  "SQLITE_LOCKED", "SQLITE_NOTADB", "SQLITE_READONLY",
]);

function errorLabel(error: unknown): string {
  // Dumbo wraps SQLite errors and preserves the native code on the cause.
  const cause: unknown = error && typeof error === "object"
    ? Object.getOwnPropertyDescriptor(error, "cause")?.value
    : undefined;
  for (const candidate of [error, cause]) {
    if (!candidate || typeof candidate !== "object") continue;
    const code: unknown = Object.getOwnPropertyDescriptor(candidate, "code")?.value;
    if (typeof code === "string" && safeCodes.has(code)) return code;
  }
  if (error instanceof SyntaxError) return "SyntaxError";
  if (error instanceof TypeError) return "TypeError";
  if (error instanceof ReferenceError) return "ReferenceError";
  if (error instanceof RangeError) return "RangeError";
  return "Error";
}

export function reportFailure(transport: "HTTP" | "MCP", operation: string, error: unknown): void {
  if (operation === "startup" && error instanceof LegacyOrganizationStream) {
    console.error(error.message);
    return;
  }
  console.error(`Cells ${transport} ${operation} failed (${errorLabel(error)})`);
}
