import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { runSikraken, runSikrakenUnityTests } from '../../src/services/sikrakenRunner';
import type { SikrakenCondition } from '../../src/services/sikrakenConditions';

const SIKRAKEN_ROOT = process.env.SIKRAKEN_ROOT ?? path.resolve(__dirname, '../../lib/sikraken');
const SCRIPT_PATH = path.join(SIKRAKEN_ROOT, 'bin/sikraken.sh');
const MAX_BUDGET_SECONDS = 120;

const functionConditionSchema = z.discriminatedUnion('kind', [
	z.object({
		kind: z.enum(['requires', 'ensures']),
		expression: z.string().min(1).describe('C expression without side effects, calls, or ternary operators'),
	}),
	z.object({
		kind: z.enum(['assume', 'check']),
		expression: z.string().min(1).describe('C expression without side effects, calls, or ternary operators'),
		line: z.number().int().positive().describe('One-based source line where the condition applies'),
	}),
]);

export const realCodeInputShape = {
	file: z.string().describe('Absolute path to a C source file containing the function to test'),
	function_name: z.string().describe('Name of the C function to generate tests for; main is not supported'),
	budget_seconds: z
		.number().int().min(1).max(MAX_BUDGET_SECONDS).default(10)
		.describe('Time budget for test generation. Default 10 seconds; maximum 120.'),
	stub_functions: z.array(z.string()).default([])
		.describe('Declared but undefined C functions to model as environment stubs'),
	ignore_initialisers: z.boolean().default(false)
		.describe('Treat initialized globals as inputs as well as globals without initializers'),
	conditions: z.array(functionConditionSchema).default([])
		.describe('Real-code conditions: requires/ensures apply to function entry/return; assume/check require a source line'),
};

export const realCodeOutputShape = {
	generatedTestFileName: z.string(),
	generatedTest: z.string(),
	generationStdout: z.string(),
	generationStderr: z.string(),
	validationStatus: z.enum(['passed', 'failed', 'cancelled']),
	validationStdout: z.string(),
	validationStderr: z.string(),
	validationError: z.string().nullable(),
};

export const config = {
	title: 'Generate and validate real-code Unity tests',
	description:
		'Runs Sikraken v3 real-code mode for a named function in a C file, returns the generated Unity test source, ' +
		'and attempts to compile and execute it with the bundled Unity runner. Reports validation output separately; ' +
		'passing tests do not prove the generated tests or modeled behavior are correct. ' +
		'Supports Linux x86_64 only and blocks for up to budget_seconds during each Sikraken run.',
	inputSchema: realCodeInputShape,
	outputSchema: realCodeOutputShape,
};

export async function callback(
	{ file, function_name, budget_seconds, stub_functions, ignore_initialisers, conditions }: {
		file: string;
		function_name: string;
		budget_seconds: number;
		stub_functions: string[];
		ignore_initialisers: boolean;
		conditions: SikrakenCondition[];
	},
	extra: { signal: AbortSignal },
): Promise<CallToolResult> {
	if (!path.isAbsolute(file) || !file.endsWith('.c')) {
		return fail('`file` must be an absolute path to a .c file.');
	}
	if (function_name === 'main') {
		return fail('Generating real-code tests for `main` is not supported; provide a callable function name.');
	}

	const fileName = path.basename(file, '.c');
	const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sikraken-mcp-real-code-'));
	const generatedTestPath = path.join(
		outputDir,
		fileName,
		'unity',
		`test_${fileName}_${function_name}.c`,
	);

	try {
		const generation = await runSikraken({
			scriptPath: SCRIPT_PATH,
			inputPath: file,
			outputDir,
			functionName: function_name,
			stubFunctions: stub_functions,
			ignoreInitialisers: ignore_initialisers,
			conditions,
			budget: budget_seconds,
			signal: extra.signal,
		});
		const generatedTest = await fs.readFile(generatedTestPath, 'utf8');

		try {
			const validation = await runSikrakenUnityTests({
				scriptPath: path.join(SIKRAKEN_ROOT, 'bin/run_unity.sh'),
				inputPath: file,
				outputDir,
				functionName: function_name,
				signal: extra.signal,
			});
			const result = {
				generatedTestFileName: path.basename(generatedTestPath),
				generatedTest,
				generationStdout: generation.stdout,
				generationStderr: generation.stderr,
				validationStatus: 'passed' as const,
				validationStdout: validation.stdout,
				validationStderr: validation.stderr,
				validationError: null,
			};
			return {
				content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
				structuredContent: result,
			};
		} catch (error) {
			const result = {
				generatedTestFileName: path.basename(generatedTestPath),
				generatedTest,
				generationStdout: generation.stdout,
				generationStderr: generation.stderr,
				validationStatus: extra.signal.aborted ? 'cancelled' as const : 'failed' as const,
				validationStdout: '',
				validationStderr: '',
				validationError: error instanceof Error ? error.message : String(error),
			};
			return {
				content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
				structuredContent: result,
			};
		}
	} catch (error) {
		return fail(error instanceof Error ? error.message : String(error));
	} finally {
		await fs.rm(outputDir, { recursive: true, force: true });
	}
}

function fail(message: string): CallToolResult {
	return { isError: true, content: [{ type: 'text', text: message }] };
}