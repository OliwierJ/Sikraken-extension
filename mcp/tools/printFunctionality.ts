import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';

const SIKRAKEN_ROOT = process.env.SIKRAKEN_ROOT ?? path.resolve(__dirname, '../../lib/sikraken');
const VERSION_PATH = path.join(SIKRAKEN_ROOT, 'bin/version.txt');

export const config = {
	title: 'Sikraken capabilities and limits',
	description:
		'Returns the Sikraken version, what it can analyse, and its known limitations. ' +
		'Call this first to decide whether Sikraken suits the code you are working on.',
	outputSchema: {
		version: z.string(),
		platform: z.string(),
		approach: z.string(),
		realCodeMode: z.string(),
		inputMechanism: z.string(),
		supportedTypes: z.array(z.string()),
		supported: z.array(z.string()),
		supportedFeatures: z.array(z.string()),
		realCodeOptions: z.array(z.string()),
		notSupported: z.array(z.string()),
		caveats: z.array(z.string()),
	},
};

export const callback = async (): Promise<CallToolResult> => {
	const version = (await fs.readFile(VERSION_PATH, 'utf8').catch(() => 'unknown')).split('\n')[0].trim();
	const capabilities = {
		version,
		platform: 'Linux x86_64; real-code mode uses gcc -m64, while Test-Comp mode may require gcc -m32 support',
		approach: 'Symbolic execution with Test-Comp and real-code modes; real-code mode generates and validates Unity tests',
		realCodeMode: 'Pass --function NAME to characterise one function from its parameters, reachable memory, globals, and stubs',
		inputMechanism: 'Test-Comp mode uses __VERIFIER_nondet_<type>(); real-code mode derives inputs from the selected function',
		supportedTypes: [
			'scalar C types, including integer and floating-point parameters',
			'pointers, including pointers to scalar values and reachable structs or arrays',
			'struct parameters passed by value',
			'typedefs of struct and function-pointer types',
			'void * parameters',
			'function-pointer parameters',
			'variadic parameter lists',
		],
		supported: [
			'function parameters and the memory reached through pointer parameters',
			'NULL pointers and lazily allocated reachable struct/array memory',
			'globals read before being written, with initialized globals kept at their initial values unless requested otherwise',
			'declared-but-undefined functions as explicit environment stubs',
			'function results, modified globals and input memory, stub call counts, exit and abort outcomes',
			'Unity test generation, compilation, execution, and gcov coverage measurement',
		],
		supportedFeatures: [
			'multiple Test-Comp nondeterministic input types and generated XML test suites',
			'project source files with --with to model real helper calls',
			'C-library or project function models with --model',
			'requires, assume, ensures, and check function conditions',
			'uninitialized memory handling and missing-function stub discovery',
		],
		realCodeOptions: [
			'--ignore-initialisers includes initialized globals as real-code inputs',
			'--uninitialised=zero initializes local variables and heap memory instead of reporting undefined reads',
			'--stub NAME declares repeatable environment stubs',
			'--stub-missing stubs reached functions missing from the file and C library',
			'--no-system-stubs disables automatic operating-system call stubs',
			'--with FILE includes another project source file',
			'--model FILE supplies a C model for a library function',
			'--requires, --assume, --ensures, and --check add function conditions',
		],
		notSupported: [
			'state that persists across multiple calls to the function',
			'pointers that alias, input pointer cycles, and input pointer chains deeper than nine objects',
			'dereferencing void pointers or function pointers recovered from input memory',
			'unmodelled external calls unless Sikraken models them or a stub/with/model is provided',
			'branch coverage that depends on signed integer wrapping',
			'source file paths containing spaces',
		],
		caveats: [
			'each real-code test starts from the C runtime initial state',
			'64-bit integers are exact within ±2^53; floating-point behavior is approximated over real values and may differ at IEEE-754 edges',
			'unsigned/signed overflow and undefined behavior should be validated separately',
			'generated tests passing proves compilation and replay against the modeled behavior, not correctness of the program or model',
		],
	};
	return {
		content: [{ type: 'text', text: JSON.stringify(capabilities, null, 2) }],
		structuredContent: capabilities,
	};
};