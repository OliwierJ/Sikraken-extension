import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { runSikraken } from '../../src/services/sikrakenRunner';
import { extractNondeterministicVariables, parseTestInputsXML } from '../../src/services/testInputParser';

const SIKRAKEN_ROOT = process.env.SIKRAKEN_ROOT ?? path.resolve(__dirname, '../../lib/sikraken');
const SCRIPT_PATH = path.join(SIKRAKEN_ROOT, 'bin/sikraken.sh');
const MAX_BUDGET_SECONDS = 120;

export const testCompInputShape = {
	file: z.string().describe('Absolute path to a C file that contains a main() calling __VERIFIER_nondet_*()'),
	budget_seconds: z
		.number().int().min(1).max(MAX_BUDGET_SECONDS).default(10)
		.describe('Time budget for the search. Larger budgets can find more paths. Default 10.'),
};

export const testCompOutputShape = {
	testCount: z.number(),
	tests: z.array(z.object({
		file: z.string(),
		inputs: z.array(z.object({ variable: z.string(), value: z.string() })),
	})),
};

export const config = {
	title: 'Generate Test-Comp test inputs',
	description:
		'Runs Sikraken v3 in Test-Comp mode on a C file and returns concrete input values, one set per generated test. ' +
		'The file must contain a main() that obtains its inputs from __VERIFIER_nondet_<type>() calls; ' +
		'plain functions are NOT yet supported by this tool. Blocks for up to budget_seconds. ' +
		'Linux x86_64 only.',
	inputSchema: testCompInputShape,
	outputSchema: testCompOutputShape,
};

export async function callback(
	{ file, budget_seconds }: { file: string; budget_seconds: number },
	extra: { signal: AbortSignal },
): Promise<CallToolResult> {
	if (!path.isAbsolute(file) || !file.endsWith('.c')) {
		return fail('`file` must be an absolute path to a .c file.');
	}

	const fileName = path.basename(file, '.c');
	const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sikraken-mcp-'));

	try {
		await runSikraken({
			scriptPath: SCRIPT_PATH,
			inputPath: file,
			outputDir,
			budget: budget_seconds,
			signal: extra.signal,
		});

		const suiteDir = path.join(outputDir, fileName, 'test-suite');
		const xmlFiles = (await fs.readdir(suiteDir))
			.filter((f) => f.startsWith('test_input-') && f.endsWith('.xml'))
			.sort();

		const variables = extractNondeterministicVariables(await fs.readFile(file, 'utf8'));
		const tests = await Promise.all(xmlFiles.map(async (xml) => {
			const values = parseTestInputsXML(await fs.readFile(path.join(suiteDir, xml), 'utf8'));
			return {
				file: xml,
				inputs: values.map((value, i) => ({ variable: variables[i] ?? `input${i + 1}`, value })),
			};
		}));

		const result = { testCount: tests.length, tests };
		return {
			content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
			structuredContent: result,
		};
	} catch (error) {
		return fail(error instanceof Error ? error.message : String(error));
	} finally {
		await fs.rm(outputDir, { recursive: true, force: true });
	}
}

function fail(message: string): CallToolResult {
	return { isError: true, content: [{ type: 'text', text: message }] };
}