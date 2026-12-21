const shared = {
  paths: ["tests/features/**/*.feature"],
  import: ["tests/support/world.ts", "tests/support/steps.ts"],
};

export default shared;
export const browser = { ...shared, worldParameters: { driver: "browser" } };
