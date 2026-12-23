const shared = {
  paths: ["tests/features/**/*.feature"],
  import: ["tests/support/world.ts", "tests/support/steps.ts", "tests/support/publishing.ts"],
};

export default shared;
const privateTable = { ...shared, paths: ["tests/features/private-table.feature"] };
export const browser = { ...shared, worldParameters: { driver: "browser" } };
export const atproto = { ...privateTable, worldParameters: { storage: "atproto" } };
export const mcp = { ...shared, worldParameters: { driver: "mcp" } };
