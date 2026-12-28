import * as assert from 'node:assert';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { exportUnityTestBundle } from '../../services/testOutputBundle';

suite('Unit: Unity test output bundle', () => {
	test('exports the generated test, Unity sources, and a Makefile with stub wrapping', async () => {
		const temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'sikraken-bundle-'));
		const projectRoot = path.join(temporaryDirectory, 'project');
		const sourcePath = path.join(projectRoot, 'src', 'example.c');
		const generatedTestPath = path.join(temporaryDirectory, 'generated.c');
		const unityDirectory = path.join(temporaryDirectory, 'Unity');
		await fs.mkdir(path.dirname(sourcePath), { recursive: true });
		await fs.mkdir(unityDirectory);
		await fs.writeFile(sourcePath, 'int example(void) { return 1; }\n', 'utf8');
		await fs.writeFile(generatedTestPath, '/* Stubs: read_sensor (declared) */\n', 'utf8');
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
			assert.ok((await fs.stat(path.join(bundleDirectory, 'generated.c'))).isFile());
			assert.ok((await fs.stat(path.join(bundleDirectory, 'unity.c'))).isFile());
			assert.match(makefile, /WRAP_FLAGS := \$\(shell printf '%s\\n' \$\(WRAP_NAMES\)/);
			assert.match(makefile, /SOURCE_DIR := \.\.\/\.\.\/\.\.\/\.\.\/\.\.\/src/);
			assert.match(makefile, /timeout 60/);
		} finally {
			await fs.rm(temporaryDirectory, { recursive: true, force: true });
		}
	});
});
