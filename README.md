<h1 align="center">Fake It Till You Type It</h1>

<p align="center">
  <strong>Claude writes the code. You mash the keyboard. It looks like you typed it.</strong>
</p>

<p align="center">
  <a href="https://github.com/Limonaa/fake-it/actions/workflows/ci.yml"><img alt="CI status" src="https://github.com/Limonaa/fake-it/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/Limonaa/fake-it/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/Limonaa/fake-it"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/github/license/Limonaa/fake-it"></a>
</p>

<p align="center">
  <a href="#installation">Installation</a> •
  <a href="#usage">Usage</a> •
  <a href="#shortcuts">Shortcuts</a> •
  <a href="#settings">Settings</a> •
  <a href="#faq">FAQ</a> •
  <a href="#contributing">Contributing</a>
</p>

A VS Code extension that keeps generated code hidden in memory and reveals it one character at a time, whichever keys you press:

```text
You press:    k    w    p    x    j    ;    a
You get:      r    e    t    u    r    n    ␣
```

## Features

- **Any key works**: letters, digits, Enter and Tab all type the next character.
- **Clean code from Claude**: no comments, no explanations, just the code.
- **Bring your own code**: load it from the clipboard instead of generating it.
- **Looks natural**: indentation, closing brackets and Backspace behave like in normal typing. You can even turn on [occasional typos](#settings).
- **Discreet**: no pop-ups, just a small progress counter in the status bar.

## Installation

You need [VS Code](https://code.visualstudio.com/) 1.100 or newer on macOS, Windows or Linux.

1. **Download** the `.vsix` file from the [latest release](https://github.com/Limonaa/fake-it/releases/latest).
2. **Install it**: in VS Code, open the Command Palette (`Cmd+Shift+P` / `Ctrl+Shift+P`), run **Extensions: Install from VSIX…** and pick the file.
3. **Set up Claude**: install [Claude Code](https://code.claude.com/docs/en/setup), then run `claude` in a terminal and log in. Skip this step if you only want to load code from the clipboard.

To update, install the newer `.vsix` the same way.

<details>
<summary>Install from the terminal instead</summary>

<br>

```bash
code --install-extension fake-it-till-u-type-it-0.4.1.vsix
```

On macOS, first run **Shell Command: Install 'code' command in PATH** from the Command Palette.

</details>

## Usage

1. Open the file the code should go into and press `Cmd+Alt+G` (`Ctrl+Alt+G` on Windows and Linux).
2. Write your prompt in the tab that opens, for example *Solve task 1 from tasks.txt*, and send it with `Cmd+Enter` / `Ctrl+Enter`.
3. Wait for **Start typing** in the status bar at the bottom of the window.
4. Press any keys. When **Everything done** appears, your keyboard is back to normal.

**Already have the code?** Copy it and press `Cmd+Alt+V` / `Ctrl+Alt+V`. The clipboard is cleared afterwards.

**Already have the task description?** Copy it and run **Fake It: Generate Code with Claude from Prompt in Clipboard** from the Command Palette.

## Shortcuts

| Action | macOS | Windows / Linux |
| --- | --- | --- |
| Generate code with Claude | `Cmd+Alt+G` | `Ctrl+Alt+G` |
| Send the prompt | `Cmd+Enter` | `Ctrl+Enter` |
| Load code from the clipboard | `Cmd+Alt+V` | `Ctrl+Alt+V` |
| Pause or resume | `Cmd+Alt+T` | `Ctrl+Alt+T` (Linux: `Ctrl+Alt+Shift+T`) |
| Start over from the beginning | `Cmd+Alt+R` | `Ctrl+Alt+R` |
| Go back one character | `Backspace` | `Backspace` |
| Stop typing or cancel the prompt | `Esc` | `Esc` |

You can also click the counter in the status bar to pause, or the spinning icon to cancel generating. To change a shortcut, open **Preferences: Open Keyboard Shortcuts** and search for "Fake It".

## Settings

Open the VS Code settings (`Cmd+,` / `Ctrl+,`) and search for "Fake It".

| Setting | Default | What it does |
| --- | --- | --- |
| `fakeIt.charsPerKey` | `1` | Characters typed per key press. |
| `fakeIt.typos` | `false` | Makes an occasional typo. The next key press deletes it, and the one after that types the right character. |
| `fakeIt.typoChance` | `3` | How often typos happen, as a percentage of letters and digits (1–50). |
| `fakeIt.autoClosePairs` | `true` | Adds the closing bracket or quote right away, like the editor does. |
| `fakeIt.groupWhitespace` | `true` | Types a whole run of spaces, or a new line with its indentation, in one key press. |
| `fakeIt.backspaceDeletes` | `true` | Backspace deletes the last character and steps back in the code. When off, it types the next character like any other key. |
| `fakeIt.removeComments` | `true` | Removes any comments and Python docstrings Claude still adds. Works for most popular languages; code in other languages is left as it is. |
| `fakeIt.discreetMode` | `true` | Shows messages in the status bar instead of pop-ups. Errors always pop up. |
| `fakeIt.showProgress` | `true` | Shows the progress counter in the status bar. |
| `fakeIt.claudePath` | `claude` | Path to the Claude Code executable. |

## FAQ

### Does it cost anything?

The extension is free. Generating code uses your own Claude subscription through Claude Code, not API credits, and counts towards the same limits as Claude Code and claude.ai.

### What can Claude see and do?

Claude gets your prompt and can read files in the open folder, for example to find a task description. It cannot change files or run commands. Your own Claude Code customizations (such as `CLAUDE.md`) are ignored, and these runs are not saved in your session history.

### I made a mess. Can I start over?

Yes. Clear the whole file or press `Cmd+Alt+R` / `Ctrl+Alt+R`, and typing starts again from the first character. The code stays in memory even after you have typed all of it.

### Why does it say "Could not start claude"?

VS Code cannot find Claude Code. Restart VS Code first. If that does not help, find the full path and paste it into the `fakeIt.claudePath` setting:

| System | Command |
| --- | --- |
| macOS / Linux | `which claude` |
| Windows (PowerShell) | `(Get-Command claude).Source` |
| Windows (cmd) | `where claude` |

### Why do I get "Not logged in" or a usage limit error?

Run `claude` in a terminal to log in or check your limits.

### Why do my keys type normal letters?

No code is loaded, or typing was stopped with `Esc`. Load or generate code and wait for **Start typing**, or resume with the pause shortcut.

### Why is there nothing in the status bar?

It may be hidden: turn it on with **View → Appearance → Status Bar**. The counter only shows while there is code left to type.

### Does it work with Vim extensions?

No. VS Code lets only one extension handle typing at a time, so it conflicts with extensions such as VSCodeVim.

### Does undo work?

`Cmd+Z` / `Ctrl+Z` removes text but does not step back in the code. Use `Backspace` instead.

## Contributing

Found a bug or have an idea? [Open an issue](https://github.com/Limonaa/fake-it/issues). To build the extension or work on the code, see [CONTRIBUTING.md](CONTRIBUTING.md). Changes in each version are listed in the [changelog](CHANGELOG.md).

## License

[MIT](LICENSE)
