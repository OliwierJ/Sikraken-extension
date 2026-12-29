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
		const sourcePath = path.join(sikrakenRoot, 'demo/real_code/linked_list.c');
		const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sikraken-v3-integration-'));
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
			assert.match(validation.stdout, /Unity tests: 2, Unity failures: 0/);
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

			const projectRoot = path.join(outputDir, 'project');
			const bundleDirectory = await exportUnityTestBundle({
				projectRoot,
				sourcePath,
				generatedTestPath,
				unityDirectory: path.join(sikrakenRoot, 'Unity'),
				functionName,
			});
			const exportedTests = await execFileAsync('make', ['test'], {
				cwd: bundleDirectory,
				maxBuffer: 10 * 1024 * 1024,
			});
			assert.match(exportedTests.stdout, /2 Tests 0 Failures 0 Ignored/);
		} finally {
			await fs.rm(outputDir, { recursive: true, force: true });
		}
	});

	test('still rejects unsupported parameter kinds', async function () {
		this.timeout(60_000);

		const sikrakenRoot = path.resolve(__dirname, '../../../lib/sikraken');
		const sourceDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'sikraken-v3-unsupported-source-'));
		const sourcePath = path.join(sourceDirectory, 'unsupported_parameters.c');
		await fs.writeFile(sourcePath, [
			'struct point { int x; int y; };',
			'int struct_by_value(struct point p) { return p.x > p.y; }',
			'int void_pointer_param(void *p) { return p == 0; }',
			'int callback_param(int (*cb)(int), int x) { return cb == 0 ? -1 : cb(x); }',
			'int variadic_sum(int count, ...) { return count; }',
		].join('\n'), 'utf8');

		const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sikraken-v3-unsupported-'));
		const scriptPath = path.join(sikrakenRoot, 'bin/sikraken.sh');

		try {
			for (const testCase of [
				{
					functionName: 'struct_by_value',
				},
				{
					functionName: 'void_pointer_param',
				},
				{
					functionName: 'variadic_sum',
				},
			]) {
				await assert.rejects(
					runSikraken({
						scriptPath,
						inputPath: sourcePath,
						outputDir: path.join(outputDir, testCase.functionName),
						functionName: testCase.functionName,
						budget: 2,
					}),
					/Sikraken failed \(11\)/,
				);
			}

			const functionPointerResult = await runSikraken({
				scriptPath,
				inputPath: sourcePath,
				outputDir: path.join(outputDir, 'callback_param'),
				functionName: 'callback_param',
				budget: 2,
			});
			assert.match(
				`${functionPointerResult.stdout}\n${functionPointerResult.stderr}`,
				/Call through a null, uninitialised or non-function pointer/,
			);
		} finally {
			await fs.rm(sourceDirectory, { recursive: true, force: true });
			await fs.rm(outputDir, { recursive: true, force: true });
		}
	});
});
