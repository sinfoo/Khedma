import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Unawaited promises lose errors silently, and more code is async online (every query is a network call).
  // Mark a deliberate fire-and-forget with `void`.
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["**/*.test.ts"], // node:test calls return promises the runner awaits
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: { "@typescript-eslint/no-floating-promises": "error" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Third-party repos cloned for research, never part of the app.
    "research/**",
    // E2E build output.
    ".next-e2e/**",
  ]),
]);

export default eslintConfig;
