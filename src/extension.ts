// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { spawn } from 'child_process';
import { spawnSync } from 'child_process';
import { Writable } from 'stream';

let debugPanel: vscode.WebviewPanel | undefined;

// This method is called when your extension is activated
// Your extension is activated the very first time the command is executed
export function activate(context: vscode.ExtensionContext) {
	// Update context based on current editor
	updateEhrqlContext();

	// Implement the debug command defined in the package.json file
	const disposable = vscode.commands.registerCommand('ehrql.debug', () => {

		const editor = vscode.window.activeTextEditor;

		if (!editor) {
			vscode.window.showErrorMessage('Please open or select an ehrQL dataset definition file to run');
			return;
		}

		// Get the workspace folder
		const workspaceFolder = vscode.workspace.getWorkspaceFolder(editor.document.uri);
		if (!workspaceFolder) {
			vscode.window.showErrorMessage('No workspace folder found');
			return;
		}

		const config = vscode.workspace.getConfiguration("opensafely");
		const dummyTablesDir = config.get("DummyTablesDir", "dummy_tables");
		let opensafelyPath: string | undefined = config.get("opensafelyPath");
		const imageVersion = config.get("EHRQLImageVersion");

		// If no path is configured, look for it in the workspace venv and fall back
		// to system install
		if (!opensafelyPath) {
			// Find possible virtual environments in this workspace folder, where an
			// opensafely executable may be found
			const venvPaths = [
				path.join(workspaceFolder.uri.fsPath, 'venv'),
				path.join(workspaceFolder.uri.fsPath, '.venv'),
				path.join(workspaceFolder.uri.fsPath, 'env')
			];

			// Check for virtual environment
			for (const venvPath of venvPaths) {
				const windowsOpensafelyPath = path.join(venvPath, 'Scripts', 'opensafely.exe');
				const unixOpenSafelyPath = path.join(venvPath, 'bin', 'opensafely');

				if (fs.existsSync(windowsOpensafelyPath)) {
					opensafelyPath = windowsOpensafelyPath;
					break;
				} else if (fs.existsSync(unixOpenSafelyPath)) {
					opensafelyPath = unixOpenSafelyPath;
					break;
				}
			}

			if (!opensafelyPath) {
				// Fallback to system-installed opensafely
				opensafelyPath = 'opensafely';
			}
		}

		if (debugPanel) {
			// If the panel is already visible, just bring it to focus
			if (debugPanel.visible) {
				debugPanel.reveal();
			} else {
				// If it's not visible, reveal it in half-width column
				debugPanel.reveal(vscode.ViewColumn.Two);
			}
		} else {
			debugPanel = vscode.window.createWebviewPanel(
				'ehrql_html_display',
				'ehrQL Dataset Output',
				vscode.ViewColumn.Beside,
				{ 
					enableScripts: true,
					localResourceRoots: [vscode.Uri.file(path.join(context.extensionPath, 'media'))]
				}
			);
			// Handle the panel disposal to clean up
			debugPanel.onDidDispose(() => { debugPanel = undefined; }, null);
		}
		
		debugPanel!.webview.html = 'Loading...';
		const css_uri = debugPanel!.webview.asWebviewUri(vscode.Uri.file(path.join(context.extensionPath, 'media/style.css')));

		// Check that the dummy tables path exists
		// If it doesn't exist, dump the ehrQL example data to the expected dummy tables directory
		// and print a warning message to the user in the output panel.
		const dummyTablesPath = path.join(workspaceFolder.uri.fsPath, dummyTablesDir);
		let output: string = "";
		if (!fs.existsSync(dummyTablesPath)) {
			vscode.window.showErrorMessage(`Dummy table path ${dummyTablesDir}/ not found, fetching example data from ehrQL`);
			const args = ['exec', `ehrql:${imageVersion}`, 'dump-example-data', "-d",  dummyTablesDir];
			// We use spawnSync here to block until the dumped dummy tables are available
			const child = spawnSync(
				opensafelyPath,
				args,
				{
					// Execute the command at the workspace root so we create the the dummy tables folder
					// in the expected place
					cwd: workspaceFolder.uri.fsPath,
				},
			);
			output += `Warning: Dummy tables not found at ${dummyTablesDir}/!\n\n`;
			if (child.status !== 0) {
				output += child.output.toString();
				debugPanel!.webview.html = getWebviewContent(output, css_uri);
				console.error(`Error dumping example data as dummy tables: exit code ${child.status}`);
				console.log(output);
				return;
			} else {
				output += `${dummyTablesDir}/ has been populated with a set of example tables (CSV files).\n\n`;
				output += 'Please note that these example data may not contain all the tables or fields that your ehrQL code requires.\n';
				output += '"Missing file" errors will report any missing tables that are expected by your ehrQL.\n\n';
			}
		}

		// Get the filename relative to the workspace folder
		const fileName = editor.document.fileName.replace(workspaceFolder.uri.fsPath + "/", "");

		// Define the command
		const args = ['exec', `ehrql:${imageVersion}`, 'debug', fileName, '--dummy-tables', dummyTablesDir, '--display-format', 'html'];

		// use spawn as it a) gives us control over stdout/err, and b) it doesnt use a shell which can be insecure
		const child = spawn(
			opensafelyPath,
			args,
			{ 
				// Execute the command at the workspace root so we have access to the file and"
				// the dummy tables folder
				cwd: workspaceFolder.uri.fsPath,
			},
		);

		child.stdout.on('data', (data: Buffer) => { output += data.toString("utf8"); });
		child.stderr.on('data', (data: Buffer) => { output += data.toString("utf8"); });
		child.on('close', (code: number | null) => {
			if (code) {
				console.error(`Error executing Python script: ${opensafelyPath} ${args.join(' ')}`);
				console.error(`Exited with ${code}`);
				console.log(output);
			} else if (!output) {
				output = "Nothing to show";
			}
			debugPanel!.webview.html = getWebviewContent(output, css_uri);			
		});

	});

	context.subscriptions.push(disposable);
	context.subscriptions.push(vscode.window.onDidChangeActiveTextEditor(updateEhrqlContext));
  return { getPanel: () => debugPanel };
}

function getWebviewContent(output: string, css_uri: vscode.Uri): string {
	const START_MARKER = "<!-- start debug output -->";
	const END_MARKER = "<!-- end debug output -->";
	console.log(output);

	const clean = output.replace(START_MARKER, "</pre>").replace(END_MARKER, "<pre>");
	const text = `<pre>${clean}</pre>`;
	console.error(text);
	return `
			<!DOCTYPE html>
			<html>
				<head>
				  <link rel="stylesheet" type="text/css" href="${css_uri}">
				</head>
				<body>
				  <div>
					${text}
				  </div>
				</body>
			 </html>
	`;
  }


function updateEhrqlContext() {
	const editor = vscode.window.activeTextEditor;
	// Do a very cursory check to ensure that this is an ehrQL file, and set a context variable
	// which is used in the package.json configuration to show the debug ehrql command options
	// We just check that it's a python file with the word "ehrql" in it; this obviously doesn't
	// limit the command to ONLY ehrQL dataset definitions, but it should ensure that it's always
	// enabled for dataset definition files, and it's removed for any python file that definitely
	// ISN'T a dataset definition
	if (editor && editor.document.languageId === 'python') {
		const documentText = editor.document.getText();
		const is_ehrql = documentText.search("ehrql") > 0;
		vscode.commands.executeCommand('setContext', 'isEhrqlFile', is_ehrql);
	}
}
