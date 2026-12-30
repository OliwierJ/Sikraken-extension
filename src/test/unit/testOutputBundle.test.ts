import * as assert from 'node:assert';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { exportUnityTestBundle } from '../../services/testOutputBundle';

suite('Unit: Unity test output bundle', () => {
	test('exports a test bundle using shared Unity sources and a project-wide Makefile', async () => {
		const temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'sikraken-bundle-'));
		const projectRoot = path.join(temporaryDirectory, 'project');
		const sourcePath = path.join(projectRoot, 'src', 'example.c');
		const generatedTestPath = path.join(temporaryDirectory, 'generated.c');
		const unityDirectory = path.join(temporaryDirectory, 'Unity');
		await fs.mkdir(path.dirname(sourcePath), { recursive: true });
		await fs.mkdir(path.dirname(generatedTestPath), { recursive: true });
		await fs.mkdir(unityDirectory);
		await fs.writeFile(sourcePath, 'int example(void) { return 1; }\n', 'utf8');
		await fs.writeFile(generatedTestPath, '/* Stubs: read_sensor (declared) */\n', 'utf8');
		await fs.writeFile(generatedTestPath.replace(/\.c$/, '_runner.c'), 'int main(void) { return 0; }\n', 'utf8');
		await fs.writeFile(path.join(path.dirname(generatedTestPath), 'cvoyant_unity.h'), '/* runner header */\n', 'utf8');
		for (const unityFile of ['unity.c', 'unity.h', 'unity_internals.h']) {
			await fs.writeFile(path.join(unityDirectory, unityFile), `/* ${unityFile} */\n`, 'utf8');
		}

		try {
			const bundleDirectory = await exportUnityTestBundle({
				projectRoot,
				sourcePath,
				generatedTestPath,
				unityDirectory,
				functionName: 'example',
			});
			const makefile = await fs.readFile(path.join(bundleDirectory, 'Makefile'), 'utf8');
			const sikrakenTestDirectory = path.join(projectRoot, 'tests', 'sikraken');
			const projectMakefile = await fs.readFile(path.join(sikrakenTestDirectory, 'Makefile'), 'utf8');
			for (const unityFile of ['unity.c', 'unity.h', 'unity_internals.h']) {
				await fs.copyFile(
					path.join(sikrakenTestDirectory, 'unity', unityFile),
					path.join(bundleDirectory, unityFile),
				);
			}
			await exportUnityTestBundle({
				projectRoot,
				sourcePath,
				generatedTestPath,
				unityDirectory,
				functionName: 'example',
			});
			assert.ok((await fs.stat(path.join(bundleDirectory, 'generated.c'))).isFile());
			assert.ok((await fs.stat(path.join(bundleDirectory, 'generated_runner.c'))).isFile());
			assert.ok((await fs.stat(path.join(bundleDirectory, 'cvoyant_unity.h'))).isFile());
			assert.ok((await fs.stat(path.join(sikrakenTestDirectory, 'unity', 'unity.c'))).isFile());
			assert.ok((await fs.stat(path.join(sikrakenTestDirectory, 'unity', 'unity.h'))).isFile());
			assert.ok((await fs.stat(path.join(sikrakenTestDirectory, 'unity', 'unity_internals.h'))).isFile());
			assert.ok((await fs.stat(path.join(bundleDirectory, '.gitignore'))).isFile());
			await assert.rejects(fs.access(path.join(bundleDirectory, 'unity.c')), { code: 'ENOENT' });
			assert.match(await fs.readFile(path.join(bundleDirectory, '.gitignore'), 'utf8'), /^build\/$/m);
			assert.match(makefile, /RUNNER_SOURCE := generated_runner\.c/);
			assert.match(makefile, /-DCVOYANT_FINDINGS_LEAVE_OUT_COVERAGE/);
			assert.match(makefile, /-DCVOYANT_GCOV/);
			assert.match(makefile, /SOURCE_DIR := \.\.\/\.\.\/\.\.\/\.\.\/\.\.\/src/);
			assert.match(makefile, /UNITY_DIR := \.\.\/\.\.\/\.\.\/unity/);
			assert.match(makefile, /timeout 60/);
			assert.match(projectMakefile, /find \. -mindepth 2/);
		} finally {
			await fs.rm(temporaryDirectory, { recursive: true, force: true });
		}
	});

	test('preserves shared Unity files and appends the build ignore rule on regeneration', async () => {
		const temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'sikraken-bundle-'));
		const projectRoot = path.join(temporaryDirectory, 'project');
		const sourcePath = path.join(projectRoot, 'src', 'example.c');
		const generatedTestPath = path.join(temporaryDirectory, 'generated.c');
		const unityDirectory = path.join(temporaryDirectory, 'Unity');
		await fs.mkdir(path.dirname(sourcePath), { recursive: true });
		await fs.mkdir(path.dirname(generatedTestPath), { recursive: true });
		await fs.mkdir(unityDirectory);
		await fs.writeFile(sourcePath, 'int example(void) { return 1; }\n', 'utf8');
		await fs.writeFile(generatedTestPath, '/* generated */\n', 'utf8');
		await fs.writeFile(generatedTestPath.replace(/\.c$/, '_runner.c'), 'int main(void) { return 0; }\n', 'utf8');
		await fs.writeFile(path.join(path.dirname(generatedTestPath), 'cvoyant_unity.h'), '/* runner */\n', 'utf8');
		for (const unityFile of ['unity.c', 'unity.h', 'unity_internals.h']) {
			await fs.writeFile(path.join(unityDirectory, unityFile), `/* ${unityFile} */\n`, 'utf8');
		}

		try {
			const bundleDirectory = await exportUnityTestBundle({
				projectRoot,
				sourcePath,
				generatedTestPath,
				unityDirectory,
				functionName: 'example',
			});
			const sharedUnityPath = path.join(projectRoot, 'tests', 'sikraken', 'unity', 'unity.c');
			await fs.writeFile(sharedUnityPath, '/* user-edited Unity */\n', 'utf8');
			const localUnityPath = path.join(bundleDirectory, 'unity.c');
			await fs.writeFile(localUnityPath, '/* locally customized Unity */\n', 'utf8');
			await fs.writeFile(path.join(bundleDirectory, '.gitignore'), 'custom-rule/\n', 'utf8');

			await exportUnityTestBundle({
				projectRoot,
				sourcePath,
				generatedTestPath,
				unityDirectory,
				functionName: 'example',
			});

			assert.strictEqual(await fs.readFile(sharedUnityPath, 'utf8'), '/* user-edited Unity */\n');
			assert.strictEqual(await fs.readFile(localUnityPath, 'utf8'), '/* locally customized Unity */\n');
			assert.strictEqual(
				await fs.readFile(path.join(bundleDirectory, '.gitignore'), 'utf8'),
				'custom-rule/\nbuild/\n',
			);
		} finally {
			await fs.rm(temporaryDirectory, { recursive: true, force: true });
		}
	});
});
