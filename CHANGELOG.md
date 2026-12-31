# Change Log

## v0.2.0 — Updated Sikraken Runtime

This release updates the Sikraken runtime to version 3.0 and renames the marketplace extension to **Sikraken Test Generator**. It adds support for more C function signatures and a more complete test-generation workflow.

### Added

- Updated Sikraken runtime to version 3.0.
- Support for a wider range of C function signatures:
  - Scalar C types, including integer and floating-point parameters
  - Pointers to scalar values and reachable structs or arrays
  - Struct parameters passed by value
  - Struct and function-pointer typedefs
  - `void *` parameters
  - Function-pointer parameters
  - Variadic parameter lists
- Coverage highlighting for generated tests in the VS Code editor.
- Exportable test bundles containing Makefiles and Unity framework files.
- Debugging support for Sikraken runtime execution and generated artifacts.
- Support for stubbing external functions during test generation.
- Annotation-based function constraints such as `requires`, `ensures`, `assume`, and `check`.
- Improved error handling and reporting for test generation.

### MCP Server Integration

The release adds an MCP server that lets VS Code Copilot and compatible MCP clients use the bundled Sikraken runtime. It provides three tools:

- `get_capabilities`: Retrieve the Sikraken version, supported modes, and known limitations.
- `generate_real_code_tests`: Generate and validate Unity tests for a named function.
- `generate_test_inputs`: Generate concrete input values for Test-Comp `main()` programs.

## v0.1.1-alpha — Initial Release

This is the first alpha release of the Sikraken VS Code extension.
### Added

- Run Sikraken directly on an active C source file.
- Generate tests for the function containing the cursor.
- Generate Unity test suites from discovered inputs.
- Display generated test inputs in a dedicated VS Code output channel.
- Support scalar function parameters and return types, including:
- Signed and unsigned integer types
- char, short, int, long, and long long
- float and double
- const-qualified scalar types
- Add configurable test-generation modes and Unity framework selection.
- Include automated tests for parsing, harness generation, input evaluation, and Sikraken execution.

### Known limitations

- Function generation does not currently support arrays, pointers, structs, enums, function pointers, or variadic arguments.
- Functions returning void cannot currently generate assertions.
- Function selection depends on VS Code C document symbols.
- The bundled Sikraken runtime currently supports Linux only.
- Generated output should be validated before being treated as a fully runnable test suite.

This release provides an initial working integration between VS Code, Sikraken, and Unity-based C test generation.

Full Changelog: https://github.com/OliwierJ/Sikraken-extension/commits/