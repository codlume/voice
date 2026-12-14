import { builtinModules } from "node:module";

import "vite-plus/test/config";
import { defineConfig } from "vite-plus";

const ignorePatterns = [
  ".audit/**",
  "**/.build/**",
  "dist",
  "dist-electron",
  "release",
  "node_modules",
  "pnpm-lock.yaml",
  "*.tsbuildinfo",
  "apps/api/worker-configuration.d.ts",
  "apps/api/migrations/meta/**",
];

const unadoptedTypeAwareRules = [
  "typescript/consistent-return",
  "typescript/no-array-delete",
  "typescript/no-base-to-string",
  "typescript/no-duplicate-type-constituents",
  "typescript/no-for-in-array",
  "typescript/no-generated-empty-object-type",
  "typescript/no-implied-eval",
  "typescript/no-meaningless-void-operator",
  "typescript/no-misused-spread",
  "typescript/no-redundant-type-constituents",
  "typescript/no-unnecessary-boolean-literal-compare",
  "typescript/no-unnecessary-template-expression",
  "typescript/no-unnecessary-type-arguments",
  "typescript/no-unnecessary-type-assertion",
  "typescript/no-unnecessary-type-conversion",
  "typescript/no-unnecessary-type-parameters",
  "typescript/no-unsafe-enum-comparison",
  "typescript/no-unsafe-type-assertion",
  "typescript/no-unsafe-unary-minus",
  "typescript/no-useless-default-assignment",
  "typescript/require-array-sort-compare",
  "typescript/restrict-template-expressions",
  "typescript/unbound-method",
];

const floatingPromises = {
  allowForKnownSafeCalls: [
    { from: "package", package: "node:test", name: ["describe", "it", "suite", "test"] },
  ],
};

export default defineConfig({
  test: {
    environment: "node",
    exclude: ["**/node_modules/**", "**/dist/**", "**/dist-electron/**", "**/.build/**"],
  },
  staged: {
    "*": "vp fmt --no-error-on-unmatched-pattern",
  },
  fmt: {
    ignorePatterns: [...ignorePatterns, "CHANGELOG.md"],
    sortPackageJson: {},
  },
  lint: {
    ignorePatterns,
    plugins: ["eslint", "oxc", "react", "unicorn", "typescript"],
    categories: {
      correctness: "warn",
      suspicious: "warn",
      perf: "warn",
    },
    rules: {
      "react-in-jsx-scope": "off",
      "eslint/no-await-in-loop": "off",
      ...Object.fromEntries(unadoptedTypeAwareRules.map((rule) => [rule, "off"])),
      "typescript/await-thenable": "error",
      "typescript/no-floating-promises": ["error", floatingPromises],
      "typescript/no-misused-promises": "error",
    },
    options: {
      reportUnusedDisableDirectives: "error",
      typeAware: true,
    },
    overrides: [
      {
        files: ["apps/desktop/src/renderer/**", "apps/desktop/src/main/index.ts"],
        rules: {
          "typescript/no-floating-promises": [
            "error",
            {
              ...floatingPromises,
              ignoreVoid: false,
              // The path is relative to the desktop package.
              allowForKnownSafePromises: [
                { from: "file", name: "Handled", path: "src/shared/handled.ts" },
              ],
            },
          ],
          // `() => void p` hides p from no-floating-promises. Write `() => { void p; }`, then end p in `.catch(rethrowUncaught)` or make it `Handled`.
          "eslint/no-void": ["error", { allowAsStatement: true }],
        },
      },
      {
        files: ["apps/desktop/src/**"],
        rules: {
          "eslint/no-restricted-imports": [
            "error",
            {
              paths: ["electron", "electron/main"].map((name) => ({
                name,
                importNames: ["ipcMain", "default"],
                message:
                  "Register IPC handlers on the owning window's webContents.ipc, so no other window can invoke them.",
              })),
            },
          ],
        },
      },
      {
        files: ["apps/desktop/src/renderer/**", "apps/desktop/src/shared/**"],
        excludeFiles: ["**/*.{test,spec}.{ts,tsx,js,jsx,mts,cts,mjs,cjs}", "**/__tests__/**"],
        rules: {
          "typescript/no-require-imports": "error",
          "eslint/no-restricted-imports": [
            "error",
            {
              paths: builtinModules
                .filter((name) => !name.startsWith("node:"))
                .map((name) => ({
                  name,
                  message:
                    "Renderer and shared modules must use the window API for privileged work.",
                })),
              patterns: [
                {
                  group: [
                    "node:*",
                    "electron",
                    "electron/**",
                    "@voice/cleanup",
                    "@voice/cleanup/download",
                    "node-llama-cpp",
                    "node-llama-cpp/**",
                  ],
                  message:
                    "Renderer and shared modules must use the window API for privileged work.",
                },
                {
                  regex: "(?i)(^|[/\\\\])[@~#]?(main|preload)([/\\\\]|$)",
                  message:
                    "Renderer and shared modules must import shared contracts instead of main or preload code.",
                },
              ],
            },
          ],
        },
      },
    ],
  },
});
