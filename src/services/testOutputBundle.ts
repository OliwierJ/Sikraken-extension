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

	const sikrakenTestDirectory = path.join(options.projectRoot, 'tests', 'sikraken');
	const sharedUnityDirectory = path.join(sikrakenTestDirectory, 'unity');
	await fs.mkdir(sharedUnityDirectory, { recursive: true });
	for (const unityFile of ['unity.c', 'unity.h', 'unity_internals.h']) {
		await copyFileIfMissing(
			path.join(options.unityDirectory, unityFile),
			path.join(sharedUnityDirectory, unityFile),
		);
		await removeIdenticalLocalUnityFile(
			path.join(outputDirectory, unityFile),
			path.join(sharedUnityDirectory, unityFile),
		);
	}
	await writeFileIfMissing(path.join(sikrakenTestDirectory, 'Makefile'), createProjectMakefile());

	const testFileName = path.basename(options.generatedTestPath);
	await fs.copyFile(options.generatedTestPath, path.join(outputDirectory, testFileName));
	const runnerPath = options.generatedTestPath.replace(/\.c$/, '_runner.c');
	const runnerFileName = path.basename(runnerPath);
	await fs.copyFile(runnerPath, path.join(outputDirectory, runnerFileName));
	const generatedDirectory = path.dirname(options.generatedTestPath);
	await fs.copyFile(
		path.join(generatedDirectory, 'cvoyant_unity.h'),
		path.join(outputDirectory, 'cvoyant_unity.h'),
	);

	const sourceDirectory = path.relative(outputDirectory, path.dirname(options.sourcePath)) || '.';
	const relativeUnityDirectory = path.relative(outputDirectory, sharedUnityDirectory) || '.';
	await fs.writeFile(
		path.join(outputDirectory, 'Makefile'),
		createMakefile(testFileName, runnerFileName, sourceDirectory, relativeUnityDirectory),
		'utf8',
	);
	await ensureBuildIgnored(outputDirectory);
	return outputDirectory;
}

async function copyFileIfMissing(sourcePath: string, destinationPath: string): Promise<void> {
	if (!(await pathExists(destinationPath))) {
		await fs.copyFile(sourcePath, destinationPath);
	}
}

async function writeFileIfMissing(filePath: string, content: string): Promise<void> {
	if (!(await pathExists(filePath))) {
		await fs.writeFile(filePath, content, 'utf8');
	}
}

async function removeIdenticalLocalUnityFile(localPath: string, sharedPath: string): Promise<void> {
	if (!(await pathExists(localPath))) {
		return;
	}
	const [localContents, sharedContents] = await Promise.all([
		fs.readFile(localPath),
		fs.readFile(sharedPath),
	]);
	if (localContents.equals(sharedContents)) {
		await fs.rm(localPath);
	}
}

async function ensureBuildIgnored(directory: string): Promise<void> {
	const gitignorePath = path.join(directory, '.gitignore');
	let content = '';
	try {
		content = await fs.readFile(gitignorePath, 'utf8');
	} catch (error) {
		if (!isMissingPathError(error)) {
			throw error;
		}
	}
	if (content.split(/\r?\n/).some((line) => line.trim() === 'build/')) {
		return;
	}
	await fs.writeFile(
		gitignorePath,
		`${content}${content && !content.endsWith('\n') ? '\n' : ''}build/\n`,
		'utf8',
	);
}

async function pathExists(filePath: string): Promise<boolean> {
	try {
		await fs.access(filePath);
		return true;
	} catch (error) {
		if (isMissingPathError(error)) {
			return false;
		}
		throw error;
	}
}

function isMissingPathError(error: unknown): boolean {
	return typeof error === 'object'
		&& error !== null
		&& 'code' in error
		&& error.code === 'ENOENT';
}

function createMakefile(
	testFileName: string,
	runnerFileName: string,
	sourceDirectory: string,
	unityDirectory: string,
): string {
	const testName = path.basename(testFileName, '.c');
	return `CC ?= gcc
MODEL_FLAGS ?= -m64
CFLAGS ?= -O0 -fwrapv -g -DUNITY_INCLUDE_DOUBLE -DUNITY_SUPPORT_64
TEST_SOURCE := ${testFileName}
RUNNER_SOURCE := ${runnerFileName}
TEST_NAME := ${testName}
SOURCE_DIR := ${sourceDirectory}
UNITY_DIR := ${unityDirectory}
BUILD_DIR := build

.PHONY: test clean

test:
\tmkdir -p "$(BUILD_DIR)"
\t$(CC) $(MODEL_FLAGS) $(CFLAGS) -Dinline= -D__inline__= -D__inline= --coverage -DCVOYANT_FINDINGS_LEAVE_OUT_COVERAGE -ffunction-sections -I. -I"$(SOURCE_DIR)" -I"$(UNITY_DIR)" -c "$(TEST_SOURCE)" -o "$(BUILD_DIR)/$(TEST_NAME).o"
\t$(CC) $(MODEL_FLAGS) $(CFLAGS) -DCVOYANT_GCOV -I. -I"$(UNITY_DIR)" -c "$(RUNNER_SOURCE)" -o "$(BUILD_DIR)/$(TEST_NAME)_runner.o"
\t$(CC) $(MODEL_FLAGS) $(CFLAGS) -I"$(UNITY_DIR)" -c "$(UNITY_DIR)/unity.c" -o "$(BUILD_DIR)/unity.o"
\t$(CC) $(MODEL_FLAGS) --coverage -Wl,--gc-sections "$(BUILD_DIR)/$(TEST_NAME).o" "$(BUILD_DIR)/$(TEST_NAME)_runner.o" "$(BUILD_DIR)/unity.o" -lm -o "$(BUILD_DIR)/$(TEST_NAME)"
\ttimeout 60 "$(BUILD_DIR)/$(TEST_NAME)"

clean:
\trm -rf "$(BUILD_DIR)"
`;
}

function createProjectMakefile(): string {
	return `SHELL := /bin/bash
.SHELLFLAGS := -eu -o pipefail -c

.PHONY: test clean

test:
\t@while IFS= read -r -d '' makefile; do $(MAKE) -C "$$\{makefile%/Makefile}" test; done < <(find . -mindepth 2 -type f -name Makefile -print0)

clean:
\t@while IFS= read -r -d '' makefile; do $(MAKE) -C "$$\{makefile%/Makefile}" clean; done < <(find . -mindepth 2 -type f -name Makefile -print0)
`;
}
