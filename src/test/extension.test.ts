import * as assert from "assert";
// You can import and use all API from the 'vscode' module
// as well as import your extension to test it
import * as vscode from "vscode";
import pWaitFor from "p-wait-for";

suite("Extension Test Suite", () => {
  vscode.window.showInformationMessage("Start all tests.");

  test("activates and registers the ehrQL debug command", async () => {
    const extension = vscode.extensions.getExtension(
      "bennettoxford.opensafely",
    );
    assert.ok(extension, "Expected the OpenSAFELY extension to be available");

    await extension.activate();

    const commands = await vscode.commands.getCommands(true);
    assert.ok(commands.includes("ehrql.debug"));
  });

  test("shows results in the output window", async () => {
    const extension = vscode.extensions.getExtension(
      "bennettoxford.opensafely",
    );
    assert.ok(extension, "Expected the OpenSAFELY extension to be available");

    const api = await extension.activate();
    const uri = vscode.Uri.joinPath(
      vscode.workspace.workspaceFolders![0].uri,
      "dataset_definition.py",
    );

    await vscode.window.showTextDocument(uri);
    vscode.commands.executeCommand("ehrql.debug");
    await pWaitFor(
      () => {
        const html = api.getPanel()?.webview.html;
        return !!html && html !== "Loading...";
      },
      { interval: 50, timeout: 50_000 },
    );

    const html = api.getPanel()!.webview.html;
    // First show is rendered
    assert.ok(html.includes("Show line 6"));
    // Second show is rendered
    assert.ok(html.includes("Show line 10"));
  });
});
