/**
 * Sikraken MCP server.
 *
 * Tool implementations live in mcp/tools. This file only registers those tools
 * and connects the server to stdio.
 *
 * RULE: stdout is the protocol channel. Never console.log here; use console.error.
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
	callback as generateRealCodeTestsCallback,
	config as generateRealCodeTestsConfig,
} from './tools/generateRealCodeInputs';
import {
	callback as generateTestInputsCallback,
	config as generateTestInputsConfig,
} from './tools/generateTestCompInputs';
import {
	callback as capabilitiesCallback,
	config as capabilitiesConfig,
} from './tools/printFunctionality';

const server = new McpServer({ name: 'sikraken', version: '0.0.1' });

server.registerTool(
	'get_capabilities',
	capabilitiesConfig,
	capabilitiesCallback,
);

server.registerTool(
	'generate_real_code_tests',
	generateRealCodeTestsConfig,
	generateRealCodeTestsCallback,
);

server.registerTool(
	'generate_test_inputs',
	generateTestInputsConfig,
	generateTestInputsCallback,
);

async function main() {
	await server.connect(new StdioServerTransport());
	console.error('Sikraken MCP server running on stdio');
}

main().catch((error) => {
	console.error('Fatal:', error);
	process.exit(1);
});
