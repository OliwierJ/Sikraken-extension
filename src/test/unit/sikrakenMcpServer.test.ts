import * as assert from 'node:assert';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport, getDefaultEnvironment } from '@modelcontextprotocol/sdk/client/stdio.js';
import { createSikrakenMcpServerDefinition } from '../../services/sikrakenMcpServer';

suite('Unit: Sikraken MCP server launch', () => {
	test('launches the registered server and discovers its tools', async function () {
		this.timeout(15_000);

		const extension = vscode.extensions.getExtension('OliwierJ.sikraken-extension');
		assert.ok(extension, 'Sikraken extension should be available in the Extension Development Host');
		assert.ok(extension.isActive, 'Sikraken extension should activate at startup to register its MCP provider');
		assert.strictEqual(extension.packageJSON.main, './out/src/extension.js');

		const extensionPath = path.resolve(__dirname, '../../../../');
		const definition = createSikrakenMcpServerDefinition(extensionPath);
		assert.ok(definition.cwd);

		const transport = new StdioClientTransport({
			command: definition.command,
			args: definition.args,
			cwd: definition.cwd.fsPath,
			env: {
				...getDefaultEnvironment(),
				ELECTRON_RUN_AS_NODE: String(definition.env.ELECTRON_RUN_AS_NODE),
				SIKRAKEN_ROOT: String(definition.env.SIKRAKEN_ROOT),
			},
			stderr: 'pipe',
		});
		let serverStderr = '';
		transport.stderr?.on('data', (chunk: Buffer | string) => {
			serverStderr += chunk.toString();
		});
		const client = new Client({ name: 'sikraken-extension-test', version: '1.0.0' });

		try {
			await client.connect(transport);
			const { tools } = await client.listTools();
			assert.deepStrictEqual(
				tools.map((tool) => tool.name).sort(),
				['generate_real_code_tests', 'generate_test_inputs', 'get_capabilities'],
			);
			const realCodeTool = tools.find((tool) => tool.name === 'generate_real_code_tests');
			assert.ok(realCodeTool, 'generate_real_code_tests should be discoverable');
			const inputProperties = (realCodeTool.inputSchema as {
				properties?: Record<string, unknown>;
			}).properties;
			assert.ok(inputProperties && Object.prototype.hasOwnProperty.call(inputProperties, 'conditions'));
		} catch (error) {
			assert.fail(`${error instanceof Error ? error.message : String(error)}\n${serverStderr}`);
		} finally {
			await client.close();
		}
	});
});
