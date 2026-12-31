# Sikraken Test Generator - VS Code Extension

The extension integrates Sikraken 3.0 real-code mode into VS Code. It asks
Sikraken to generate Unity characterization tests for a C function, then
compiles and runs those tests with Sikraken's Unity runner and reports gcov
coverage. Sikraken itself provides the analysis and test generation; the
extension does not build a separate function harness.

## Features

- Generate tests for the C function under the cursor, or select a function
  from the active C file.
- Use Sikraken's v3 support for pointers, arrays, structs in reachable memory,
  globals, declared stubs, and function side effects.
- Compile and execute generated Unity tests, and show test and coverage results.
- Highlight covered and missed lines in the selected function after successful
  Unity validation, including a distinct highlight for partially taken
  branches; highlights clear when the source changes.
- Export generated Unity test bundles into the developer's project under `tests/sikraken/`.
- Keep optional debug logs in the extension's storage area.
- Provide Sikraken's Test-Comp MCP tools to Copilot in VS Code.

## Requirements

- VS Code `1.140` or newer and Node.js/npm when building from source.
- Linux x86_64.
- The bundled Sikraken 3.0 runtime under `lib/sikraken`.
- Bash, `timeout`, `prlimit`, GCC with 64-bit support, `gcov`, and GNU Make.

On Ubuntu, install the host tools with:

```bash
sudo apt install bash coreutils gcc make
```

The Eclipse runtime, parser, and Unity framework are included in the Sikraken
installation. The host compiler and Linux utilities are not. The distributed
VSIX includes Sikraken under `lib/sikraken`; the runtime is excluded from Git.
When running from a source checkout or packaging the extension yourself, first
install Sikraken manually into `lib/sikraken`.

## Use on Windows with WSL

The extension does not run Sikraken natively on Windows. Windows users can use
it through WSL 2: VS Code connects to a Linux distribution, and the extension
and Sikraken run inside that Linux environment.

1. Install WSL 2 with Ubuntu from Windows PowerShell:

   ```powershell
   wsl --install -d Ubuntu
   ```

   Restart Windows if prompted, then finish creating your Ubuntu user.
2. Install the **WSL** extension for VS Code (published by Microsoft).
3. In the Ubuntu terminal, install the Linux host tools:

   ```bash
   sudo apt update
   sudo apt install bash coreutils gcc make
   ```

4. Download the Sikraken Test Generator `.vsix` package and make it accessible
   inside WSL. In the Ubuntu terminal, install it into the WSL VS Code
   environment:

   ```bash
   code --install-extension /path/to/sikraken-extension.vsix
   ```

   Replace the example path with the actual location of the downloaded file.
   Alternatively, connect VS Code to WSL, open the Extensions view, select
   **... → Install from VSIX...**, and choose the package. Make sure the
   extension is installed in WSL, not only in Windows.
5. Open your C project in the WSL-connected VS Code window. Keep the project
   in the WSL filesystem (for example, under `~/projects`) rather than under
   `/mnt/c`.

The VSIX includes the Sikraken runtime, but its Linux host tools must be
installed in WSL, not Windows. The existing Linux prerequisites apply there,
including `timeout`, `prlimit`, GCC with 64-bit support, `gcov`, and GNU Make.
The Ubuntu WSL environment provides the Linux environment Sikraken requires;
this does not add native Windows support. To run or package the extension from
source instead, follow [Build and run](#build-and-run).

## Build and run

```bash
git clone https://github.com/OliwierJ/Sikraken-extension.git
cd Sikraken-extension
# Install Sikraken 3.0 into lib/sikraken
npm install
npm run compile
```

Press `F5` in VS Code to launch the Extension Development Host.

The extension registers the Sikraken MCP server automatically. Copilot in
VS Code can start it when needed; no separate MCP server setup is required.
Its MCP tools report Sikraken capabilities, generate and validate real-code
Unity tests for a named function, and generate Test-Comp inputs for files whose
`main()` uses `__VERIFIER_nondet_*()`.

## Usage

1. Open a C source file and place the cursor inside the function to test.
   If the cursor is not inside a function, Sikraken Test Generator offers the functions it
   found in the file.
2. Choose **Generate and Validate Unity Tests with Sikraken** from the editor
   context menu or Command Palette.
3. Sikraken generates the Unity test file; the extension compiles and runs it.
   The generated C file opens in the editor, and the **Sikraken** output
   channel shows Sikraken's output, Unity's result, and gcov coverage for the
   complete source file. Coverage lines are highlighted only within the
   selected function, not in helper functions it calls; click the
   clear-coverage button in the editor title or run **Sikraken: Clear Coverage**
   to remove them.

Generated test bundles are stored in the project's `tests/sikraken/` directory,
with one generated test and runner per function bundle. Unity sources are shared
in `tests/sikraken/unity/`; each bundle has a `build/` ignore rule. Run
`make test` from `tests/sikraken/` to rebuild and execute all generated suites,
or run it from an individual function bundle to execute only that suite.
Set `sikraken.preserveTestBundle` to `false` to compile and validate the tests
without exporting or opening a project bundle; the temporary test output is
removed after the run. Previously exported bundles are left untouched. The
default is `true`.
The tests characterise the current behavior of the selected function. Enable
`sikraken.debugMode` to save separate Sikraken and Unity logs and metadata in
extension storage. Adjust
`sikraken.sikrakenBudget` to change the generation time budget in seconds. Set
`sikraken.stubFunctions` to the names of declared functions Sikraken should
model as environment stubs, or enable `sikraken.ignoreInitialisers` when
initialized globals should be treated as inputs.

Sikraken conditions can be written immediately above a function definition:

```c
///sik require 'size > 0; length(buffer) >= size'
///sik ensure 'result >= 0'
///sik assume '24: buffer != 0'
///sik check '31: result < size'
int process(char *buffer, int size) {
    /* ... */
}
```

Use `require`/`requires` and `ensure`/`ensures` for function-level
preconditions and postconditions. Separate multiple conditions of one type with
semicolons. `assume` and `check` entries require a one-based source line before
the expression (`line: expression`), as Sikraken applies them at a particular
statement. These annotations are parsed for the selected function and passed
to Sikraken individually.

## Limitations

- Sikraken analyses one C file at a time. Functions declared but not defined
  must be modelled by Sikraken or listed in `sikraken.stubFunctions`.
- Tests run one function call from the C runtime's initial state. They do not
  cover behavior that requires state to persist across multiple calls.
- Input pointers do not alias or form cycles, and lazily created pointer
  chains are limited to nine objects.
- Sikraken 3.0 real-code mode accepts by-value struct parameters, `void *`,
  function pointers, and variadic arguments. Generated tests still need to be
  compiled and run; generation alone does not establish that they are valid.
- Source file paths containing spaces are not supported by the current
  Sikraken CLI runner; the Sikraken maintainer needs to fix its parser invocation.
- Signed overflow and floating-point behavior have modelling limitations.
- Passing generated Unity tests validates that they compile and match the
  behavior Sikraken modelled; it does not prove that behavior is correct.

The Sikraken installation includes four runnable examples under
`demo/real_code/`; its demo documentation details supported inputs, generated
assertions, and current analysis limits.
