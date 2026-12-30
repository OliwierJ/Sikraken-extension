import * as assert from 'node:assert';
import { execFile } from 'node:child_process';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { promisify } from 'node:util';
import { parseGcov } from '../services/gcovParser';
import { runSikraken, runSikrakenUnityTests } from '../services/sikrakenRunner';
import { exportUnityTestBundle } from '../services/testOutputBundle';

const execFileAsync = promisify(execFile);
suite('Integration: Sikraken v3 real-code workflow', () => {
	test('generates, compiles, and runs a Unity test suite for a demo function', async function () {
		this.timeout(60_000);

		const sikrakenRoot = path.resolve(__dirname, '../../../lib/sikraken');
		const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sikraken-v3-integration-'));
		const projectRoot = path.join(outputDir, 'project');
		const sourceDirectory = path.join(projectRoot, 'src');
		const sourcePath = path.join(sourceDirectory, 'linked_list.c');
		await fs.mkdir(sourceDirectory, { recursive: true });
		await fs.cp(path.join(sikrakenRoot, 'demo/real_code'), sourceDirectory, { recursive: true });
		const functionName = 'list_find';
		const generatedTestPath = path.join(
			outputDir,
			'linked_list',
			'unity',
			`test_linked_list_${functionName}.c`,
		);

		try {
			await runSikraken({
				scriptPath: path.join(sikrakenRoot, 'bin/sikraken.sh'),
				inputPath: sourcePath,
				outputDir,
				functionName,
				budget: 10,
			});
			assert.ok((await fs.stat(generatedTestPath)).isFile());

			const validation = await runSikrakenUnityTests({
				scriptPath: path.join(sikrakenRoot, 'bin/run_unity.sh'),
				inputPath: sourcePath,
				outputDir,
				functionName,
			});
			assert.match(validation.stdout, /Unity tests: 3, Unity failures: 0/);
			assert.match(validation.stdout, /gcov branches: \d+(?:\.\d+)?% of \d+/);
			const gcovReportPath = path.join(
				outputDir,
				'linked_list',
				'unity',
				'build',
				functionName,
				`${path.basename(sourcePath)}.gcov`,
			);
			const coverage = parseGcov(await fs.readFile(gcovReportPath, 'utf8'));
			assert.ok(coverage.covered.length > 0, 'gcov report should contain covered source lines');

			await exportUnityTestBundle({
				projectRoot,
				sourcePath,
				generatedTestPath,
				unityDirectory: path.join(sikrakenRoot, 'Unity'),
				functionName,
			});
			const exportedTests = await execFileAsync('make', ['test'], {
				cwd: path.join(projectRoot, 'tests', 'sikraken'),
				maxBuffer: 10 * 1024 * 1024,
			});
			assert.match(exportedTests.stdout, /3 Tests 0 Failures 0 Ignored/);
		} finally {
			await fs.rm(outputDir, { recursive: true, force: true });
		}
	});

	test('generates and validates Unity tests for formerly unsupported parameter kinds', async function () {
		this.timeout(60_000);

		const sikrakenRoot = path.resolve(__dirname, '../../../lib/sikraken');
		const workDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'sikraken-v3-parameter-support-'));
		const sourcePath = path.join(workDirectory, 'parameter_support.c');
		await fs.writeFile(sourcePath, [
			'#include <stdarg.h>',
			'struct point { int x; int y; };',
			'typedef struct point point_t;',
			'typedef int (*callback_fn)(int);',
			'int struct_by_value(struct point p) { return p.x; }',
			'int typedef_struct_by_value(point_t p) { return p.y; }',
			'int void_pointer_param(void *p) { return p == 0; }',
			'int callback_param(int (*cb)(int), int x) { return cb == 0 ? -1 : cb(x); }',
			'int callback_typedef_param(callback_fn cb, int x) { return cb == 0 ? -1 : cb(x); }',
			'int variadic_sum(int count, ...) {',
			'  va_list args;',
			'  va_start(args, count);',
			'  int sum = 0;',
			'  for (int i = 0; i < count; ++i) sum += va_arg(args, int);',
			'  va_end(args);',
			'  return sum;',
			'}',
		].join('\n'), 'utf8');

		const outputDir = path.join(workDirectory, 'output');
		const scriptPath = path.join(sikrakenRoot, 'bin/sikraken.sh');
		const unityScriptPath = path.join(sikrakenRoot, 'bin/run_unity.sh');

		try {
			for (const functionName of [
				'struct_by_value',
				'typedef_struct_by_value',
				'void_pointer_param',
				'callback_param',
				'callback_typedef_param',
				'variadic_sum',
			]) {
				const functionOutputDir = path.join(outputDir, functionName);
				const generation = await runSikraken({
					scriptPath,
					inputPath: sourcePath,
					outputDir: functionOutputDir,
					functionName,
					budget: 2,
				});
				assert.match(generation.stdout, /Generated: \d+ tests/);

				const validation = await runSikrakenUnityTests({
					scriptPath: unityScriptPath,
					inputPath: sourcePath,
					outputDir: functionOutputDir,
					functionName,
				});
				assert.match(validation.stdout, /Unity tests: \d+, Unity failures: 0/);
			}
		} finally {
			await fs.rm(workDirectory, { recursive: true, force: true });
		}
	});
});
