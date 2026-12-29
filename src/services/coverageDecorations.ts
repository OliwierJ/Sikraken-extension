import * as vscode from 'vscode';

export class CoverageDecorations implements vscode.Disposable {
	private readonly coveredDecoration = vscode.window.createTextEditorDecorationType({
		isWholeLine: true,
		backgroundColor: new vscode.ThemeColor('diffEditor.insertedLineBackground'),
		overviewRulerColor: new vscode.ThemeColor('editorOverviewRuler.addedForeground'),
		overviewRulerLane: vscode.OverviewRulerLane.Right,
	});

	private readonly missedDecoration = vscode.window.createTextEditorDecorationType({
		isWholeLine: true,
		backgroundColor: new vscode.ThemeColor('diffEditor.removedLineBackground'),
		overviewRulerColor: new vscode.ThemeColor('editorOverviewRuler.deletedForeground'),
		overviewRulerLane: vscode.OverviewRulerLane.Right,
	});

	private readonly partialDecoration = vscode.window.createTextEditorDecorationType({
		isWholeLine: true,
		border: '1px solid',
		borderColor: new vscode.ThemeColor('editorWarning.foreground'),
		overviewRulerColor: new vscode.ThemeColor('editorOverviewRuler.warningForeground'),
		overviewRulerLane: vscode.OverviewRulerLane.Right,
	});

	private readonly coverageByDocument = new Map<string, {
		functionRange: vscode.Range;
		coverage: { covered: number[]; missed: number[]; partial: number[] };
	}>();

	show(
		document: vscode.TextDocument,
		functionRange: vscode.Range,
		coverage: { covered: number[]; missed: number[]; partial: number[] },
	): void {
		this.coverageByDocument.set(document.uri.toString(), { functionRange, coverage });
		this.refreshVisibleEditors(vscode.window.visibleTextEditors);
	}

	refreshVisibleEditors(editors: readonly vscode.TextEditor[]): void {
		for (const editor of editors) {
			const coverage = this.coverageByDocument.get(editor.document.uri.toString());
			if (!coverage) {
				this.clearEditor(editor);
				continue;
			}
			const { functionRange, coverage: lines } = coverage;
			const inFunction = (line: number): boolean => (
				line >= functionRange.start.line &&
				(line < functionRange.end.line ||
					(line === functionRange.end.line && functionRange.end.character > 0))
			);
			const toRanges = (lines: number[]): vscode.Range[] => lines
				.filter(inFunction)
				.map((line) => new vscode.Range(line, 0, line, 0));

			editor.setDecorations(this.coveredDecoration, toRanges(lines.covered));
			editor.setDecorations(this.missedDecoration, toRanges(lines.missed));
			editor.setDecorations(this.partialDecoration, toRanges(lines.partial));
		}
	}

	clearDocument(document: vscode.TextDocument): void {
		const documentKey = document.uri.toString();
		this.coverageByDocument.delete(documentKey);
		for (const editor of vscode.window.visibleTextEditors) {
			if (editor.document.uri.toString() === documentKey) {
				this.clearEditor(editor);
			}
		}
	}

	clearAll(): void {
		this.coverageByDocument.clear();
		this.refreshVisibleEditors(vscode.window.visibleTextEditors);
	}

	dispose(): void {
		this.clearAll();
		this.coveredDecoration.dispose();
		this.missedDecoration.dispose();
		this.partialDecoration.dispose();
	}

	private clearEditor(editor: vscode.TextEditor): void {
		editor.setDecorations(this.coveredDecoration, []);
		editor.setDecorations(this.missedDecoration, []);
		editor.setDecorations(this.partialDecoration, []);
	}
}
