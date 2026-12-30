import * as fs from 'node:fs/promises';
import * as path from 'node:path';

export function getUnityTestBundleDirectory(
	projectRoot: string,
	sourcePath: string,
	functionName: string,
): string {
	const relativeSourcePath = path.relative(projectRoot, sourcePath);
	const sourcePathWithoutExtension = relativeSourcePath.slice(0, -path.extname(relativeSourcePath).length);
	return path.join(projectRoot, 'tests', 'sikraken', sourcePathWithoutExtension, functionName);
}

export async function exportUnityTestBundle(options: {
	projectRoot: string;
	sourcePath: string;
	generatedTestPath: string;
	unityDirectory: string;
	functionName: string;
}): Promise<string> {
	const outputDirectory = getUnityTestBundleDirectory(
		options.projectRoot,
		options.sourcePath,
		options.functionName,
	);
	await fs.mkdir(outputDirectory, { recursive: true });

	const testFileName = path.basename(options.generatedTestPath);
	await fs.copyFile(options.generatedTestPath, path.join(outputDirectory, testFileName));
	const runnerPath = options.generatedTestPath.replace(/\.c$/, '_runner.c');
	const runnerFileName = path.basename(runnerPath);
	await fs.copyFile(runnerPath, path.join(outputDirectory, runnerFileName));
	for (const unityFile of ['unity.c', 'unity.h', 'unity_internals.h']) {
		await fs.copyFile(
			path.join(options.unityDirectory, unityFile),
			path.join(outputDirectory, unityFile),
		);
	}
	const generatedDirectory = path.dirname(options.generatedTestPath);
	await fs.copyFile(
		path.join(generatedDirectory, 'cvoyant_unity.h'),
		path.join(outputDirectory, 'cvoyant_unity.h'),
	);

	const sourceDirectory = path.relative(outputDirectory, path.dirname(options.sourcePath)) || '.';
	await fs.writeFile(
		path.join(outputDirectory, 'Makefile'),
		createMakefile(testFileName, runnerFileName, sourceDirectory),
		'utf8',
	);
	return outputDirectory;
}

function createMakefile(testFileName: string, runnerFileName: string, sourceDirectory: string): string {
	const testName = path.basename(testFileName, '.c');
	return `CC ?= gcc
MODEL_FLAGS ?= -m64
CFLAGS ?= -O0 -fwrapv -g -DUNITY_INCLUDE_DOUBLE -DUNITY_SUPPORT_64
TEST_SOURCE := ${testFileName}
RUNNER_SOURCE := ${runnerFileName}
TEST_NAME := ${testName}
SOURCE_DIR := ${sourceDirectory}
BUILD_DIR := build

.PHONY: test clean

test:
\tmkdir -p "$(BUILD_DIR)"
\t$(CC) $(MODEL_FLAGS) $(CFLAGS) -Dinline= -D__inline__= -D__inline= --coverage -DCVOYANT_FINDINGS_LEAVE_OUT_COVERAGE -ffunction-sections -I. -I"$(SOURCE_DIR)" -c "$(TEST_SOURCE)" -o "$(BUILD_DIR)/$(TEST_NAME).o"
\t$(CC) $(MODEL_FLAGS) $(CFLAGS) -DCVOYANT_GCOV -I. -c "$(RUNNER_SOURCE)" -o "$(BUILD_DIR)/$(TEST_NAME)_runner.o"
\t$(CC) $(MODEL_FLAGS) $(CFLAGS) -I. -c unity.c -o "$(BUILD_DIR)/unity.o"
\t$(CC) $(MODEL_FLAGS) --coverage -Wl,--gc-sections "$(BUILD_DIR)/$(TEST_NAME).o" "$(BUILD_DIR)/$(TEST_NAME)_runner.o" "$(BUILD_DIR)/unity.o" -lm -o "$(BUILD_DIR)/$(TEST_NAME)"
\ttimeout 60 "$(BUILD_DIR)/$(TEST_NAME)"

clean:
\trm -rf "$(BUILD_DIR)"
`;
}
