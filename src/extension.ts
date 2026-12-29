import * as vscode from 'vscode';
import { generateTestsOnFunction } from './commands/generateTestsOnFunctionCommand';
import { showInstallInstructions } from './commands/showInstallInstructionsCommand';
import { CoverageDecorations } from './services/coverageDecorations';
import { deleteDebugArtifacts, openDebugArtifacts, openLatestDebugRun } from './services/debugArtifacts';
import { createSikrakenMcpServerDefinition } from './services/sikrakenMcpServer';

export function activate(context: vscode.ExtensionContext) {
	const outputChannel = vscode.window.createOutputChannel('Sikraken');
	const coverageDecorations = new CoverageDecorations();
	context.subscriptions.push(outputChannel);
	context.subscriptions.push(coverageDecorations);
	context.subscriptions.push(
		vscode.workspace.onDidChangeTextDocument((event) => coverageDecorations.clearDocument(event.document)),
		vscode.window.onDidChangeVisibleTextEditors((editors) => coverageDecorations.refreshVisibleEditors(editors)),
		vscode.window.onDidChangeActiveTextEditor(() => {
			coverageDecorations.refreshVisibleEditors(vscode.window.visibleTextEditors);
		}),
	);

	context.subscriptions.push(vscode.lm.registerMcpServerDefinitionProvider('sikraken', {
		provideMcpServerDefinitions: () => [createSikrakenMcpServerDefinition(context.extensionPath)],
	}));

	context.subscriptions.push(
		vscode.commands.registerCommand('sikraken.showInstallInstructions', () => showInstallInstructions(context)),
		vscode.commands.registerCommand(
			'sikraken.generateTestsOnFunction',
			() => generateTestsOnFunction(context, outputChannel, coverageDecorations),
		),
		vscode.commands.registerCommand('sikraken.clearCoverage', () => coverageDecorations.clearAll()),
		vscode.commands.registerCommand(
			'sikraken.openDebugArtifacts',
			() => openDebugArtifacts(context.globalStorageUri.fsPath),
		),
		vscode.commands.registerCommand(
			'sikraken.openLatestDebugRun',
			() => openLatestDebugRun(context.globalStorageUri.fsPath),
		),
		vscode.commands.registerCommand(
			'sikraken.deleteDebugArtifacts',
			() => deleteDebugArtifacts(context.globalStorageUri.fsPath),
		),
	);
}

export function deactivate() {}
