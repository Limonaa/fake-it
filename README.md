# Fake It Till You Type It

Ask Claude for code, then "type" it yourself: every key you press reveals the next character of the generated code in the editor. Nothing is shown up front — the code appears only as you type.

## Features

- **Generate with Claude** — write a prompt of any length (multi-line task descriptions too); the answer is kept in memory, not written to a file or shown anywhere.
- **Clean code only** — Claude is told to return bare code with no comments, explanations or extra examples, and any comments that slip through are removed automatically.
- **Load from clipboard** — use code from any other source, with its own shortcut.
- **Type with any key** — letters, digits, Enter and Tab all reveal the next character (configurable).
- **Real Backspace** — deletes the last revealed character and steps back in the code, so you can "fix a typo" and type it again.
- **Occasional typos (optional)** — every now and then a letter is first replaced by a neighboring key; the next key press deletes it and the one after that types the right character. Off by default.
- **Natural whitespace** — letters appear one key press at a time, while a run of spaces gets a single key press and a line break comes with its indentation, like the editor's auto-indent.
- **Natural auto-closing** — typing `(`, `[`, `{` or a quote shows the closing one right away with the cursor in between, and the closing one is later typed over, just like in a normal editor.
- **Works with any keyboard** — dead keys (e.g. `"` on US-International) and the macOS press-and-hold accent menu also reveal code instead of inserting their own characters.
- **Discreet by default** — no pop-ups: short messages ("Start typing", "Everything done") appear briefly in the status bar, and while Claude is generating only a small spinning icon is shown there (click it to cancel).
- **Progress counter** — a keyboard icon and a percentage (e.g. `26%`) in the status bar, with no extension name; click it to pause or resume, or hide it with `fakeIt.showProgress`.

## Requirements

- [VS Code](https://code.visualstudio.com/) 1.100 or newer on **macOS, Windows or Linux**.
- [Claude Code](https://code.claude.com/docs/en/setup) installed and signed in — only needed for **Generate Code with Claude**. After installing, run `claude` once in a terminal and log in with your Claude account. The extension uses your own Claude subscription, not API credits.

Check that Claude Code is ready:

```bash
claude -p "say hi"
```

## Installation

### From a release (recommended)

1. Download the latest `fake-it-till-u-type-it-x.y.z.vsix` from the [Releases](https://github.com/Limonaa/fake-it/releases/latest) page.
2. In VS Code open the Command Palette (`Cmd+Shift+P` on macOS, `Ctrl+Shift+P` on Windows and Linux) and run **Extensions: Install from VSIX…**.
3. Select the downloaded file.

Or from a terminal (on macOS, first run **Shell Command: Install 'code' command in PATH** from the Command Palette):

```bash
code --install-extension fake-it-till-u-type-it-0.4.0.vsix
```

To update, install the newer `.vsix` the same way — it replaces the old version.

### From source

Requires [Node.js](https://nodejs.org/) 20 or newer.

```bash
git clone https://github.com/Limonaa/fake-it.git
cd fake-it
npm install
npx @vscode/vsce package
code --install-extension fake-it-till-u-type-it-0.4.0.vsix
```

To work on the extension itself, open the folder in VS Code and press `F5` (`Fn+F5` on most Mac keyboards) to start a development window with the extension loaded.

#### Tests

| Command | What it does |
| --- | --- |
| `npm run test:unit` | Runs the unit tests in `test/` once, with [Vitest](https://vitest.dev/). |
| `npm run test:unit:watch` | Runs the unit tests again whenever a file changes. |
| `npm run test:unit:types` | Type-checks the unit tests. |
| `npm test` | Compiles, lints and runs the Mocha tests in `src/test` inside a downloaded copy of VS Code. |

The unit tests need neither VS Code nor a Claude login: they use an in-memory stand-in for the VS Code API (`test/mocks/vscode.ts`) and a fake Claude Code process. They require Node.js 22.12 or newer. Tests marked `it.fails` describe known bugs; once a bug is fixed its test starts failing, as a reminder to change it back to a normal `it`.

## Usage

1. Open a folder and the file the code should go into.
2. Press the **Generate** shortcut below (or run **Fake It: Generate Code with Claude**). A temporary prompt tab opens — write the prompt there, e.g. *Solve task 1 from tasks.txt* or paste a whole task description, then press `Cmd+Enter` / `Ctrl+Enter`. The tab closes without saving and you are back in your file.
3. Wait for the "Start typing" message in the status bar (the bar at the very bottom of the window), then start typing.
4. When everything has been typed, "Everything done" appears and the keyboard works normally again.

Alternatively copy code and press the **Load from clipboard** shortcut (the clipboard is cleared afterwards).

If the task description is already copied (e.g. from a website), run **Fake It: Generate Code with Claude from Prompt in Clipboard** from the Command Palette (`Cmd+Shift+P` / `Ctrl+Shift+P`): the clipboard text is sent to Claude as the prompt, without opening the prompt tab.

| Action | macOS | Windows | Linux |
| --- | --- | --- | --- |
| Generate code with Claude (opens the prompt tab) | `Cmd+Alt+G` | `Ctrl+Alt+G` | `Ctrl+Alt+G` |
| Send the prompt / cancel it | `Cmd+Enter` / `Esc` | `Ctrl+Enter` / `Esc` | `Ctrl+Enter` / `Esc` |
| Load code from the clipboard | `Cmd+Alt+V` | `Ctrl+Alt+V` | `Ctrl+Alt+V` |
| Pause / resume typing | `Cmd+Alt+T` | `Ctrl+Alt+T` | `Ctrl+Alt+Shift+T` |
| Restart typing from the beginning of the code | `Cmd+Alt+R` | `Ctrl+Alt+R` | `Ctrl+Alt+R` |
| Delete the last character and step back | `Backspace` | `Backspace` | `Backspace` |
| Stop typing (resume with the pause shortcut) | `Esc` | `Esc` | `Esc` |

On Linux, `Ctrl+Alt+T` is left alone because most desktops use it to open a terminal. All shortcuts can be changed in **Preferences: Open Keyboard Shortcuts** (search for "Fake It").

The code stays in memory after it has been typed. Clearing the file by hand (e.g. select all + Backspace) starts it over from the beginning automatically, and the restart shortcut does the same at any time. Typing over a selection replaces it, like a normal key press.

## Extension Settings

| Setting | Default | Description |
| --- | --- | --- |
| `fakeIt.charsPerKey` | `1` | Number of characters revealed per key press. |
| `fakeIt.groupWhitespace` | `true` | Give whitespace its own key press: a run of spaces or tabs appears at once, and a line break comes with the indentation of the next line. Letters are always revealed separately. |
| `fakeIt.removeComments` | `true` | Remove comments (and Python docstrings) from generated code. Supports Python, JavaScript/TypeScript, Java, C/C++, C#, Go, Rust, Kotlin, Swift, PHP, OCaml, F#, Haskell, Lua, SQL, shell, Ruby and more; other languages are left unchanged. |
| `fakeIt.autoClosePairs` | `true` | Imitate auto-closing: an opening bracket or quote shows its closing one right away, which is later typed over. |
| `fakeIt.backspaceDeletes` | `true` | Backspace deletes the last revealed character (or a whole run of indentation) and moves back in the code. When off, Backspace reveals the next chunk like any other key. |
| `fakeIt.typos` | `false` | Make an occasional typo: a letter or digit is first replaced by a neighboring key, the next key press (or Backspace) deletes it and the one after that types the right character. |
| `fakeIt.typoChance` | `3` | How often a typo happens when `fakeIt.typos` is on, as a percentage of letters and digits (1–50). |
| `fakeIt.discreetMode` | `true` | Show messages briefly in the status bar instead of as pop-up notifications, and only a small spinning icon while Claude is generating. Errors are always shown as notifications. |
| `fakeIt.showProgress` | `true` | Show the typing progress (percentage) in the status bar. |
| `fakeIt.claudePath` | `claude` | Path to the Claude Code executable. |

## Troubleshooting

**"Could not start claude"** — VS Code cannot find the Claude Code executable. Find its full path and put it in the `fakeIt.claudePath` setting:

| System | Command | Typical result |
| --- | --- | --- |
| macOS / Linux | `which claude` | `/Users/you/.local/bin/claude` |
| Windows (PowerShell) | `(Get-Command claude).Source` | `C:\Users\you\.local\bin\claude.exe` |
| Windows (cmd) | `where claude` | same as above |

On macOS and Linux this usually happens when Claude Code was installed through a version manager such as `nvm`, or when VS Code was started before Claude Code was installed — restarting VS Code often helps.

**"Not logged in" or a usage limit error** — run `claude` in a terminal to sign in or check your plan's limits. The extension shares the same limits as Claude Code and claude.ai.

**Keys type normally** — load some code first (generate it or load it from the clipboard) and wait for "Start typing". Typing also stops automatically when all of the code has been inserted, and after `Esc`.

**Nothing appears in the status bar** — the status bar may be hidden: run **View → Appearance → Status Bar**. The progress counter is only shown while there is code left to type, and only if `fakeIt.showProgress` is on.

## Privacy

Prompts are sent to Claude through your local Claude Code installation. It runs in safe mode, so your own Claude Code customizations (`CLAUDE.md`, output styles, hooks, plugins) do not change the answer, and these runs are not saved in your Claude Code session history. Claude gets read-only access (`Read`, `Glob`, `Grep`) to the open workspace folder so it can read task descriptions; it cannot create, modify or delete files or run commands.

## How It Works

Every printable key press in VS Code runs the built-in `type` command. While the extension is active it handles that command itself and inserts the next chunk of the stored code instead of the pressed key. Enter and Tab are bound to the same action through context-aware key bindings. Backspace removes the last revealed chunk and moves back in the stored code; if the text before the cursor is not the revealed code (for example after moving the cursor), it falls back to a normal Backspace.

## Known Issues

- Only one extension can override the `type` command at a time, so this extension conflicts with Vim emulation extensions such as VSCodeVim.
- Undo (`Cmd+Z` / `Ctrl+Z`) does not move back in the stored code — use Backspace to step back.

## License

[MIT](LICENSE)
