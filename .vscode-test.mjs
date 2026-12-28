import { defineConfig } from '@vscode/test-cli';

export default defineConfig({
	files: 'out/src/test/**/*.test.js',
	launchArgs: [
		process.cwd(),
		'--disable-extension=GitHub.copilot',
		'--disable-extension=GitHub.copilot-chat'
	],
});
