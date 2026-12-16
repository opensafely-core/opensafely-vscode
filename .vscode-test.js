import { defineConfig } from "@vscode/test-cli";

export default defineConfig({
  files: "out/test/**/*.test.js",
  version: "1.150.0",
  installExtensions: ["ms-python.python"],
  workspaceFolder: "./test/fixtures/workspace",
  mocha: {
    timeout: 50_000,
  },
});
