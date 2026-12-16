import { defineConfig } from "@vscode/test-cli";

export default defineConfig({
  files: "out/test/**/*.test.js",
  version: "1.150.0",
  installExtensions: ["ms-python.python"],
  workspaceFolder: "./test/fixtures/workspace",
  mocha: {
    timeout: 50_000,
  },
  launchArgs: [
    "--disable-extension=github.copilot",
    "--disable-extension=github.copilot-chat",
  ],
  settings: {
    "chat.disableAIFeatures": true,
    "chat.agent.enabled": false,
    "chat.mcp.access": "none",
    "chat.mcp.discovery.enabled": false,
    "chat.agentHost.devContainer.enabled": false,
    "chat.remoteAgentHostsEnabled": false,
  },
});
