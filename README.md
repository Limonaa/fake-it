# Fake It Till You Type It

Ask Claude for code, then "type" it yourself: every key you press reveals the next few characters of the generated code in the editor. Nothing is shown up front — the code appears only as you type.

## Features

- **Generate with Claude** — describe what you need; the answer is kept in memory, not written to a file or shown anywhere.
- **Load from clipboard** — use code from any other source.
- **Type with any key** — letters, digits, Enter, Tab and Backspace all reveal the next chunk.
- **Progress in the status bar** — click it to pause or resume.
- **Exact indentation** — code is inserted verbatim, without auto-indent or auto-closing brackets.
- **Natural indentation** — after a line break the whole indentation appears with a single key press, like the editor's auto-indent.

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
code --install-extension fake-it-till-u-type-it-0.1.0.vsix
```

### From source

Requires [Node.js](https://nodejs.org/) 20 or newer.

```bash
git clone https://github.com/Limonaa/fake-it.git
cd fake-it
npm install
npx @vscode/vsce package
code --install-extension fake-it-till-u-type-it-0.1.0.vsix
```

To work on the extension itself, open the folder in VS Code and press `F5` (`Fn+F5` on most Mac keyboards) to start a development window with the extension loaded.

## Usage

1. Open a folder and the file the code should go into.
2. Press the **Generate** shortcut below (or run **Fake It: Generate Code with Claude**) and enter a prompt, e.g. *Solve task 1 from tasks.txt*.
3. Wait for the "characters loaded" notification, then start typing.

Alternatively copy code and run **Fake It: Load Code from Clipboard**.

| Action | macOS | Windows | Linux |
| --- | --- | --- | --- |
| Generate code with Claude | `Cmd+Alt+G` | `Ctrl+Alt+G` | `Ctrl+Alt+G` |
| Pause / resume typing | `Cmd+Alt+T` | `Ctrl+Alt+T` | `Ctrl+Alt+Shift+T` |
| Stop typing | `Esc` | `Esc` | `Esc` |

On Linux, `Ctrl+Alt+T` is left alone because most desktops use it to open a terminal. All shortcuts can be changed in **Preferences: Open Keyboard Shortcuts** (search for "Fake It").

## Extension Settings

| Setting | Default | Description |
| --- | --- | --- |
| `fakeIt.charsPerKey` | `2` | Number of characters revealed per key press. |
| `fakeIt.groupWhitespace` | `true` | Reveal a whole run of spaces or tabs with one key press, so indentation after a line break appears at once — like the editor's auto-indent after Enter. |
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

**Keys type normally** — load some code first (generate it or load it from the clipboard). Typing stops automatically when all of the code has been inserted.

## Privacy

Prompts are sent to Claude through your local Claude Code installation. Claude gets read-only access (`Read`, `Glob`, `Grep`) to the open workspace folder so it can read task descriptions; it cannot create, modify or delete files or run commands.

## How It Works

Every printable key press in VS Code runs the built-in `type` command. While the extension is active it handles that command itself and inserts the next chunk of the stored code instead of the pressed key. Enter, Tab and Backspace are bound to the same action through context-aware key bindings.

## Known Issues

- Only one extension can override the `type` command at a time, so this extension conflicts with Vim emulation extensions such as VSCodeVim.

## License

[MIT](LICENSE)
