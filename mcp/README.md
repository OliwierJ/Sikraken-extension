# Sikraken MCP server

This server exposes both Sikraken real-code and Test-Comp workflows through MCP:

- `generate_real_code_tests` generates a Unity test file for a named function,
  attempts to compile and run it using Sikraken's Unity runner, and returns
  the generated C source plus separate validation status/output. It accepts
  optional generation budget, declared external-function stubs,
  initialized-global settings, and real-code conditions.
- `generate_test_inputs` expects a C file with `main()` calling
  `__VERIFIER_nondet_*()` and returns the generated XML test inputs.
- `get_capabilities` reports the bundled Sikraken version and known limits.

Generated artifacts are kept only in a temporary directory while Sikraken runs.
The MCP tool returns the generated Unity source or parsed Test-Comp input values
for the LLM, then removes the temporary files; it does not leave test files in
the developer's project. A successful generation is reported separately from
successful compilation/execution; passing generated tests do not prove program
correctness.

When installed in VS Code, the extension registers this server automatically
for Copilot and VS Code starts it on demand. The setup below is only needed to
run the MCP server independently of the extension.

## Setup (Linux x86_64)

```bash
cd mcp
npm install
```

Set `SIKRAKEN_ROOT` if Sikraken is not in `../lib/sikraken`.

## Try it with MCP Inspector

```bash
npm run inspect
```

Call `get_capabilities`, then `generate_test_inputs` with:

```json
{"file": "/absolute/path/to/SampleCode/simple_if.c", "budget_seconds": 5}
```

For real-code mode, call `generate_real_code_tests` with a C source file and a
function name other than `main`:

```json
{
  "file": "/absolute/path/to/linked_list.c",
  "function_name": "list_find",
  "budget_seconds": 10,
  "stub_functions": [],
  "ignore_initialisers": false
}
```

## Connect Claude Code

```bash
claude mcp add sikraken -- npx tsx /absolute/path/to/repo/mcp/server.ts
```

## Connect Claude Desktop

Add the server to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "sikraken": {
      "command": "npx",
      "args": ["tsx", "/absolute/path/to/repo/mcp/server.ts"]
    }
  }
}
```

Real-code mode supports only the functions, input shapes, and external-call
models supported by the installed Sikraken version. In particular, external
functions must be declared stubs when Sikraken requires it; the MCP server does
not implement a general mocking system.
