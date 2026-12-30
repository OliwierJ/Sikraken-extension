import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { loadSikrakenSettings } from '../settings';
import { createDebugRun } from '../services/debugArtifacts';
import { ensureSikrakenPrerequisites } from '../services/sikrakenPrerequisites';
import { parseFunctionConditions, type SikrakenCondition } from '../services/sikrakenConditions';
import { CoverageDecorations } from '../services/coverageDecorations';
import { parseGcov } from '../services/gcovParser';
import { exportUnityTestBundle, getUnityTestBundleDirectory } from '../services/testOutputBundle';
import { runSikraken, runSikrakenUnityTests, UnityValidationError } from '../services/sikrakenRunner';

type FunctionChoice = vscode.QuickPickItem & {
	functionName: string;
	range: vscode.Range;
};

const FUNCTION_NAME_PATTERN = /^([A-Za-z_][A-Za-z0-9_]*)\s*(?:\(|$)/;
const SIKRAKEN_PATH = 'lib/sikraken/bin/sikraken.sh';

export async function generateTestsOnFunction(
	context: vscode.ExtensionContext,
	outputChannel: vscode.OutputChannel,
	coverageDecorations: CoverageDecorations,
): Promise<void> {
	const activeEditor = vscode.window.activeTextEditor;
	if (!activeEditor || activeEditor.document.languageId !== 'c') {
		void vscode.window.showInformationMessage('Open a C source file to generate Sikraken tests.');
		return;
	}
	if (activeEditor.document.uri.scheme !== 'file') {
		void vscode.window.showErrorMessage('Sikraken needs a saved C source file on disk.');
		return;
	}
	if (activeEditor.document.isDirty && !(await activeEditor.document.save())) {
		void vscode.window.showErrorMessage('Save the C source file before generating Sikraken tests.');
		return;
	}

	const sourcePath = activeEditor.document.uri.fsPath;
	const sikrakenScriptPath = context.asAbsolutePath(SIKRAKEN_PATH);
	const unityScriptPath = path.join(path.dirname(sikrakenScriptPath), 'run_unity.sh');
	if (!(await ensureSikrakenPrerequisites(context, sikrakenScriptPath))) {
		return;
	}

	const functionChoice = await selectFunction(activeEditor);
	if (!functionChoice) {
		return;
	}
	coverageDecorations.clearAll();
	const sourceVersion = activeEditor.document.version;
	if (functionChoice.functionName === 'main') {
		void vscode.window.showInformationMessage('Generating tests for main() is not supported.');
		return;
	}
	let conditions: SikrakenCondition[];
	try {
		conditions = parseFunctionConditions(
			activeEditor.document.getText(),
			functionChoice.range.start.line,
		);
	} catch (error) {
		void vscode.window.showErrorMessage(`Could not parse Sikraken annotations: ${errorMessage(error)}`);
		return;
	}

	const settings = loadSikrakenSettings(activeEditor.document.uri);
	let debugArtifactsDir: string | undefined;
	if (settings.debugMode) {
		const debugRun = await createDebugRun(context.globalStorageUri.fsPath);
		debugArtifactsDir = debugRun.runDirectory;
	}

	const projectRoot = vscode.workspace.getWorkspaceFolder(activeEditor.document.uri)?.uri.fsPath
		?? path.dirname(sourcePath);
	const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sikraken-'));
	const fileName = path.basename(sourcePath, path.extname(sourcePath));
	const runtimeGeneratedTestPath = path.join(
		outputDir,
		fileName,
		'unity',
		`test_${fileName}_${functionChoice.functionName}.c`,
	);
	const runtimeGeneratedRunnerPath = runtimeGeneratedTestPath.replace(/\.c$/, '_runner.c');
	const projectTestDirectory = getUnityTestBundleDirectory(projectRoot, sourcePath, functionChoice.functionName);
	const generatedTestPath = path.join(projectTestDirectory, path.basename(runtimeGeneratedTestPath));

	outputChannel.clear();
	outputChannel.appendLine(`Source: ${sourcePath}`);
	outputChannel.appendLine(`Function: ${functionChoice.functionName}`);
	outputChannel.appendLine(settings.preserveTestBundle
		? `Output: ${generatedTestPath}`
		: 'Output: temporary only (removed after validation)');
	outputChannel.show(true);

	let bundleExported = false;
	try {
		await vscode.window.withProgress(
			{
				location: vscode.ProgressLocation.Notification,
				title: 'Generating and validating Sikraken Unity tests...',
				cancellable: true,
			},
			async (progress, token) => {
				const abortController = new AbortController();
				token.onCancellationRequested(() => abortController.abort());

				try {
					progress.report({ increment: 10, message: 'Generating Unity tests...' });
					const result = await runSikraken({
						scriptPath: sikrakenScriptPath,
						inputPath: sourcePath,
						outputDir,
						functionName: functionChoice.functionName,
						stubFunctions: settings.stubFunctions,
						ignoreInitialisers: settings.ignoreInitialisers,
						uninitialised: settings.uninitialised,
						stubMissing: settings.stubMissing,
						noSystemStubs: settings.noSystemStubs,
						conditions,
						budget: settings.sikrakenBudget,
						debugMode: settings.debugMode,
						debugArtifactsDir,
						signal: abortController.signal,
					});
					appendProcessOutput(outputChannel, 'Sikraken', result);

					await fs.access(runtimeGeneratedTestPath);
					await fs.access(runtimeGeneratedRunnerPath);
					await fs.access(path.join(outputDir, fileName, 'unity', 'cvoyant_unity.h'));
					if (settings.preserveTestBundle) {
						const bundleExists = await directoryExists(projectTestDirectory);
						const replaceBundle = !bundleExists || await vscode.window.showWarningMessage(
							`A Sikraken test bundle already exists at ${projectTestDirectory}. Replacing it may overwrite files you edited.`,
							{ modal: true },
							'Replace',
						) === 'Replace';
						if (replaceBundle) {
							await exportUnityTestBundle({
								projectRoot,
								sourcePath,
								generatedTestPath: runtimeGeneratedTestPath,
								unityDirectory: path.resolve(path.dirname(unityScriptPath), '../Unity'),
								functionName: functionChoice.functionName,
							});
							bundleExported = true;
						} else {
							outputChannel.appendLine('Existing test bundle left unchanged by user.');
						}
					}
					progress.report({ increment: 60, message: 'Compiling and running generated tests...' });

					let validationOutput = '';
					let coverageUnavailable: string | undefined;
					try {
						const validation = await runSikrakenUnityTests({
							scriptPath: unityScriptPath,
							inputPath: sourcePath,
							outputDir,
							functionName: functionChoice.functionName,
							debugArtifactsDir,
							signal: abortController.signal,
						});
						const buildDirectory = path.join(
							outputDir,
							fileName,
							'unity',
							'build',
							functionChoice.functionName,
						);
						const gcovPath = path.join(buildDirectory, `${path.basename(sourcePath)}.gcov`);
						try {
							const gcovText = await fs.readFile(gcovPath, 'utf8');
							if (activeEditor.document.version === sourceVersion) {
								coverageDecorations.show(activeEditor.document, functionChoice.range, parseGcov(gcovText));
							} else {
								coverageUnavailable = 'The source changed during validation; coverage highlights were not applied.';
							}
						} catch (error) {
							coverageUnavailable = `Could not read the gcov report: ${errorMessage(error)}`;
							appendError(outputChannel, 'Coverage highlights unavailable', error);
						}
						appendProcessOutput(outputChannel, 'Unity validation', validation);
						validationOutput = validation.stdout;
					} catch (error) {
						appendError(outputChannel, 'Unity validation failed', error);
						if (bundleExported) {
							await openGeneratedTest(generatedTestPath);
						}
						if (abortController.signal.aborted) {
							void vscode.window.showWarningMessage(
								bundleExported
									? `Unity validation cancelled. The generated test file is at ${generatedTestPath}`
									: 'Unity validation cancelled. The temporary generated test was discarded.',
							);
						} else {
							const validationMessage = error instanceof UnityValidationError
								? error.message
								: errorMessage(error);
							void vscode.window.showErrorMessage(
								bundleExported
									? `Sikraken generated tests, but ${validationMessage}. See the Sikraken output and generated file: ${generatedTestPath}`
									: `Sikraken generated tests, but ${validationMessage}. The temporary generated test was discarded${settings.preserveTestBundle ? '; the existing bundle was left unchanged' : ''}; see the Sikraken output for details.`,
							);
						}
						return;
					}

					if (bundleExported) {
						await openGeneratedTest(generatedTestPath);
					}
					const testSummary = validationOutput.match(/Unity tests: [^\r\n]*/)?.[0];
					const coverageSummary = validationOutput.match(/gcov branches: [^\r\n]*/)?.[0];
					const summary = [testSummary, coverageSummary].filter(Boolean).join('; ');
					progress.report({ increment: 100, message: 'Generated and validated Sikraken tests.' });
					const successMessage = bundleExported
							? summary
								? `Sikraken tests generated and validated: ${summary}`
								: 'Sikraken tests generated and validated.'
							: settings.preserveTestBundle
								? summary
									? `Sikraken tests generated and validated (existing bundle left unchanged): ${summary}`
									: 'Sikraken tests generated and validated (existing bundle left unchanged).'
							: summary
								? `Sikraken tests generated and validated (bundle not saved): ${summary}`
								: 'Sikraken tests generated and validated (bundle not saved).';
					if (coverageUnavailable) {
						void vscode.window.showWarningMessage(`${successMessage} ${coverageUnavailable}`);
					} else {
						void vscode.window.showInformationMessage(successMessage);
					}
				} catch (error) {
					appendError(outputChannel, 'Sikraken failed', error);
					if (abortController.signal.aborted) {
						void vscode.window.showWarningMessage('Sikraken test generation cancelled.');
					} else {
						void vscode.window.showErrorMessage(
							`Could not generate Sikraken tests: ${errorMessage(error)}`,
						);
					}
				}
			},
		);
	} finally {
		await fs.rm(outputDir, { recursive: true, force: true });
	}
}

async function directoryExists(directoryPath: string): Promise<boolean> {
	try {
		await fs.access(directoryPath);
		return true;
	} catch (error) {
		if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT') {
			return false;
		}
		throw error;
	}
}

async function selectFunction(editor: vscode.TextEditor): Promise<FunctionChoice | undefined> {
	let symbols: vscode.DocumentSymbol[] | undefined;
	try {
		symbols = await vscode.commands.executeCommand<vscode.DocumentSymbol[]>(
			'vscode.executeDocumentSymbolProvider',
			editor.document.uri,
		);
	} catch (error) {
		void vscode.window.showErrorMessage(
			`Could not read C function symbols: ${errorMessage(error)}`,
		);
		return undefined;
	}
	if (!symbols) {
		void vscode.window.showErrorMessage('No C function symbols are available for this file.');
		return undefined;
	}

	const choices = flattenSymbols(symbols)
		.filter((symbol) => symbol.kind === vscode.SymbolKind.Function)
		.map((symbol): FunctionChoice | undefined => {
			const match = symbol.name.match(FUNCTION_NAME_PATTERN);
			if (!match) {
				return undefined;
			}
			return {
				label: symbol.name,
				description: `${editor.document.fileName}:${symbol.range.start.line + 1}`,
				functionName: match[1],
				range: symbol.range,
			};
		})
		.filter((choice): choice is FunctionChoice => choice !== undefined);

	if (choices.length === 0) {
		void vscode.window.showInformationMessage('No supported C functions were found in this file.');
		return undefined;
	}

	const cursorPosition = editor.selection.active;
	const containingFunction = choices
		.filter((choice) => choice.range.contains(cursorPosition))
		.sort((left, right) => {
			const leftLength = editor.document.offsetAt(left.range.end) - editor.document.offsetAt(left.range.start);
			const rightLength = editor.document.offsetAt(right.range.end) - editor.document.offsetAt(right.range.start);
			return leftLength - rightLength;
		})[0];
	if (containingFunction) {
		return containingFunction;
	}

	return vscode.window.showQuickPick(choices, {
		placeHolder: 'Select the function to generate Unity tests for',
	});
}

function flattenSymbols(symbols: vscode.DocumentSymbol[]): vscode.DocumentSymbol[] {
	return symbols.flatMap((symbol) => [symbol, ...flattenSymbols(symbol.children)]);
}

async function openGeneratedTest(testPath: string): Promise<void> {
	const document = await vscode.workspace.openTextDocument(testPath);
	await vscode.window.showTextDocument(document);
}

function appendProcessOutput(
	outputChannel: vscode.OutputChannel,
	title: string,
	result: { stdout: string; stderr: string },
): void {
	outputChannel.appendLine(`--- ${title}: stdout ---`);
	outputChannel.append(result.stdout || '(no output)\n');
	outputChannel.appendLine(`--- ${title}: stderr ---`);
	outputChannel.append(result.stderr || '(no output)\n');
}

function appendError(outputChannel: vscode.OutputChannel, title: string, error: unknown): void {
	outputChannel.appendLine(`--- ${title} ---`);
	outputChannel.appendLine(errorMessage(error));
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
