# Contributing

Bug reports, ideas and pull requests are welcome.

## Set up the project

You need [Node.js](https://nodejs.org/) 22.12 or newer.

```bash
git clone https://github.com/Limonaa/fake-it.git
cd fake-it
npm install
```

Open the folder in VS Code and press `F5` (`Fn+F5` on most Mac keyboards). A second window opens with the extension loaded.

## Run the tests

| Command | What it does |
| --- | --- |
| `npm run test:unit` | Runs the unit tests in `test/` once, with [Vitest](https://vitest.dev/). |
| `npm run test:unit:watch` | Runs the unit tests again whenever a file changes. |
| `npm run test:unit:types` | Type-checks the unit tests. |
| `npm test` | Compiles, lints and runs the tests in `src/test` inside a downloaded copy of VS Code. |

The unit tests need neither VS Code nor a Claude login: they use an in-memory stand-in for the VS Code API (`test/mocks/vscode.ts`) and a fake Claude Code process.

To document a known bug, add a test marked `it.fails`. Once the bug is fixed the test starts failing, as a reminder to change it back to a normal `it`.

## Build a `.vsix`

```bash
npx @vscode/vsce package
```

Install the file it creates with **Extensions: Install from VSIX…** in VS Code.

## How it works

Every printable key press in VS Code runs the built-in `type` command. While the extension is active, it handles that command itself and inserts the next piece of the stored code instead of the pressed key. Enter and Tab are bound to the same action through key bindings that only apply while typing.

Backspace removes the last revealed piece and moves back in the stored code. If the text before the cursor is not the revealed code, for example after moving the cursor, it works like a normal Backspace.
