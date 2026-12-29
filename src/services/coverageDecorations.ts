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

	private readonly editorsByDocument = new Map<string, Set<vscode.TextEditor>>();

	show(
		editor: vscode.TextEditor,
		functionRange: vscode.Range,
		coverage: { covered: number[]; missed: number[] },
	): void {
		this.clearDocument(editor.document);
		const inFunction = (line: number): boolean => (
			line >= functionRange.start.line &&
			(line < functionRange.end.line ||
				(line === functionRange.end.line && functionRange.end.character > 0))
		);
		const toRanges = (lines: number[]): vscode.Range[] => lines
			.filter(inFunction)
			.map((line) => new vscode.Range(line, 0, line, 0));

		editor.setDecorations(this.coveredDecoration, toRanges(coverage.covered));
		editor.setDecorations(this.missedDecoration, toRanges(coverage.missed));

		const documentKey = editor.document.uri.toString();
		const editors = this.editorsByDocument.get(documentKey) ?? new Set<vscode.TextEditor>();
		editors.add(editor);
		this.editorsByDocument.set(documentKey, editors);
	}

	clearDocument(document: vscode.TextDocument): void {
		const documentKey = document.uri.toString();
		const editors = this.editorsByDocument.get(documentKey);
		if (!editors) {
			return;
		}
		for (const editor of editors) {
			editor.setDecorations(this.coveredDecoration, []);
			editor.setDecorations(this.missedDecoration, []);
		}
		this.editorsByDocument.delete(documentKey);
	}

	clearAll(): void {
		for (const editors of this.editorsByDocument.values()) {
			for (const editor of editors) {
				editor.setDecorations(this.coveredDecoration, []);
				editor.setDecorations(this.missedDecoration, []);
			}
		}
		this.editorsByDocument.clear();
	}

	dispose(): void {
		this.clearAll();
		this.coveredDecoration.dispose();
		this.missedDecoration.dispose();
	}
}
