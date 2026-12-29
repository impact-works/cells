import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig(
  globalIgnores([".*/", "**/dist/", "**/coverage/", "landing-page/worker/index.js"]),
  js.configs.recommended,
  {
    files: ["**/*.{ts,tsx,mts,cts}"],
    extends: [tseslint.configs.recommended],
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { ignoreRestSiblings: true }],
    },
  },
  {
    files: ["packages/acceptance/support/**/*.ts"],
    ignores: ["packages/acceptance/support/world.ts"],
    rules: {
      "no-restricted-imports": ["error", {
        name: "@cucumber/cucumber",
        message: "Import steps from ./world.js so Given uses application setup and When/Then use the selected driver.",
      }],
    },
  },
  {
    // The launcher deliberately replaces low-level errors. Docker output can contain credentials.
    files: ["scripts/demo-network.ts", "scripts/demo-state.ts"],
    rules: { "preserve-caught-error": "off" },
  },
  {
    files: ["**/*.mjs", "eslint.config.js"],
    languageOptions: { globals: globals.nodeBuiltin },
  },
  {
    files: ["landing-page/worker/{assignment,main,demo,pricing,signup}.js"],
    languageOptions: { globals: globals.browser },
  },
  // landing-page/scripts/bundle.mjs inserts signup and interaction scripts into main.js.
  {
    files: ["landing-page/worker/main.js"],
    languageOptions: { globals: { track: "readonly" } },
    rules: { "no-unused-vars": ["error", { varsIgnorePattern: "^(form|followUp)$" }] },
  },
  {
    files: ["landing-page/worker/{demo,pricing,signup}.js"],
    languageOptions: {
      globals: {
        $: "readonly", mark: "readonly", form: "readonly", followUp: "readonly",
        motion: "readonly", stage: "readonly", track: "readonly",
      },
    },
  },
  {
    files: ["landing-page/worker/backend.js"],
    languageOptions: {
      globals: { ...globals.worker, page: "readonly", pricing: "readonly", assets: "readonly" },
    },
  },
);
