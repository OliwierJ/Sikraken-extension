import * as assert from 'node:assert';
import * as path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport, getDefaultEnvironment } from '@modelcontextprotocol/sdk/client/stdio.js';
import { createSikrakenMcpServerDefinition } from '../../services/sikrakenMcpServer';

suite('Unit: Sikraken MCP server launch', () => {
	test('launches the registered server and discovers its tools', async function () {
		this.timeout(15_000);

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
		} catch (error) {
			assert.fail(`${error instanceof Error ? error.message : String(error)}\n${serverStderr}`);
		} finally {
			await client.close();
		}
	});
});
