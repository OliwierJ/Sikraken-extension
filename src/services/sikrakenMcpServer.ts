import * as path from 'node:path';
import * as vscode from 'vscode';

export function createSikrakenMcpServerDefinition(extensionPath: string): vscode.McpStdioServerDefinition {
	const definition = new vscode.McpStdioServerDefinition(
		'Sikraken',
		process.execPath,
		[path.join(extensionPath, 'out', 'mcp', 'server.js')],
		{
			ELECTRON_RUN_AS_NODE: '1',
			SIKRAKEN_ROOT: path.join(extensionPath, 'lib', 'sikraken'),
		},
		'0.1.1',
	);
	definition.cwd = vscode.Uri.file(extensionPath);
	return definition;
}
