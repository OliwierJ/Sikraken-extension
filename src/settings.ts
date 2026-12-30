import * as vscode from 'vscode';

export type SikrakenSettings = {
	sikrakenBudget: number;
	stubFunctions: string[];
	ignoreInitialisers: boolean;
	uninitialised: 'finding' | 'zero';
	stubMissing: boolean;
	noSystemStubs: boolean;
	debugMode: boolean;
	preserveTestBundle: boolean;
}

export function loadSikrakenSettings(resource: vscode.Uri): SikrakenSettings {
	const config = vscode.workspace.getConfiguration('sikraken', resource);
	return {
		sikrakenBudget: config.get<number>('sikrakenBudget', 10),
		stubFunctions: config.get<string[]>('stubFunctions', []),
		ignoreInitialisers: config.get<boolean>('ignoreInitialisers', false),
		uninitialised: config.get<'finding' | 'zero'>('uninitialised', 'finding'),
		stubMissing: config.get<boolean>('stubMissing', false),
		noSystemStubs: config.get<boolean>('noSystemStubs', false),
		debugMode: config.get<boolean>('debugMode', false),
		preserveTestBundle: config.get<boolean>('preserveTestBundle', true),
	};
}
