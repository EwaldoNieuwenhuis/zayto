const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");
const unusedImports = require("eslint-plugin-unused-imports");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: [
      "dist/**",
      "android/**",
      "ios/**",
      "node_modules/**",
      ".expo/**",
      "coverage/**",
    ],
  },
  {
    plugins: {
      "unused-imports": unusedImports,
    },
    rules: {
      // Auto-fixable error for unused imports (enforced in CI + auto-removed by autofix.yml)
      "unused-imports/no-unused-imports": "error",
      // React Compiler experimental rules: keep as warnings for standard state-reset hooks
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
    },
  },
  {
    files: ["scripts/**/*.mjs"],
    languageOptions: {
      globals: {
        process: "readonly",
        console: "readonly",
      },
    },
  },
]);
