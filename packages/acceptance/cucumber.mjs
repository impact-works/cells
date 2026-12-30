import "tsx";

const shared = {
  import: [
    "packages/acceptance/support/world.ts",
    "packages/acceptance/support/steps.ts",
    "packages/acceptance/support/publishing.ts",
    "packages/acceptance/support/identity.ts",
    "packages/acceptance/support/organizations.ts",
  ],
};

export default shared;
const privateTable = { ...shared, paths: ["features/private-table.feature"] };
export const browser = { ...shared, worldParameters: { driver: "browser" } };
export const atproto = { ...privateTable, worldParameters: { storage: "atproto" } };
export const mcp = { ...shared, worldParameters: { driver: "mcp" } };
