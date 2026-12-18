# Change Log

All notable changes to this extension are documented in this file, following [Keep a Changelog](https://keepachangelog.com/).

## [0.4.1] - 2026-12-18

### Added

- Unit tests (Vitest) for every feature, run in CI together with a type check of the tests.

### Fixed

Comment removal (`fakeIt.removeComments`) no longer damages valid code:

- JavaScript/TypeScript regular expressions containing `/*` (e.g. `/\/*$/`) were read as a block comment and the rest of the file was deleted.
- Perl `$#array` was read as a comment and the line was cut off.
- Haskell `{-# LANGUAGE ... #-}` pragmas were removed.
- Nested block comments in Rust, Swift, Kotlin, Scala and Dart left part of the comment behind.
- PHP `#` comments were not removed; PHP 8 attributes such as `#[Pure]` are kept.

## [0.4.0] - 2026-12-18

### Added

- Optional typos (`fakeIt.typos`, off by default): now and then a letter or digit is first replaced by a neighboring key on a QWERTY keyboard, the next key press (or Backspace) deletes it and the one after that types the right character. `fakeIt.typoChance` sets how often (3% of letters and digits by default).
- **Generate Code with Claude from Prompt in Clipboard** (Command Palette): sends the copied text to Claude as the prompt, without opening the prompt tab.
- **Restart Typing from the Beginning** (`Cmd+Alt+R` / `Ctrl+Alt+R`): moves back to the start of the generated code, also after all of it has been typed.

### Changed

- The status bar counter no longer shows the extension name: just a keyboard icon and the percentage (e.g. `26%`).
- In discreet mode a small spinning icon now appears in the status bar as soon as the prompt is sent and stays until the code is ready. Clicking it cancels the generation.

### Fixed

- Clearing the whole file (select all + Backspace, cut, ...) left the code in the middle, so typing continued from there. It now starts over from the beginning.
- A key press over a selection inserted code next to it instead of replacing it.

## [0.3.0] - 2026-12-09

### Added

- Prompt tab: **Generate Code with Claude** opens a temporary editor tab for prompts of any length, including multi-line task descriptions. `Cmd+Enter` / `Ctrl+Enter` sends it, `Esc` cancels.
- Shortcut for **Load Code from Clipboard**: `Cmd+Alt+V` / `Ctrl+Alt+V`.
- `fakeIt.removeComments` setting (on by default): comments and Python docstrings are removed from generated code.
- Natural auto-closing (`fakeIt.autoClosePairs`, on by default): an opening bracket or quote shows its closing one right away with the cursor in between, and the closing one is later typed over. Backspace over the opening one removes both.

### Changed

- Stricter instructions for Claude: code only, with no comments, explanations, example usage or tests.
- Claude Code now runs in safe mode without saving the session, so a personal `CLAUDE.md` or output style can no longer add comments or prose, and generated code does not show up in the Claude Code session history. Older Claude Code versions fall back to the previous behavior.
- Letters are no longer revealed together with the whitespace that follows them (`t` and the space in `t -> ()` now take two key presses). Runs of spaces still take a single key press.

### Fixed

- Dead keys (e.g. `"` on US-International) and the macOS press-and-hold accent menu inserted their own characters and made the document drift away from the code; they now reveal code like any other key.

## [0.2.0] - 2026-12-06

### Added

- Backspace now really deletes: it removes the last revealed character (or a whole run of indentation) and moves back in the code. Controlled by the new `fakeIt.backspaceDeletes` setting (on by default).
- Discreet mode, on by default (`fakeIt.discreetMode`): messages appear briefly in the status bar instead of as pop-ups, and only a small spinner is shown while Claude is generating.
- `fakeIt.showProgress` setting to hide the percentage counter in the status bar.

### Changed

- Shorter messages: "Start typing" when code is loaded and "Everything done" when it has all been typed.
- Backspace has its own command (`fakeIt.backspace`) instead of revealing the next chunk.

## [0.1.1] - 2026-12-04

### Added

- `fakeIt.groupWhitespace` setting (on by default): indentation and other runs of spaces or tabs are revealed with a single key press.

### Changed

- `fakeIt.charsPerKey` now defaults to 1, so each key press reveals one character.

### Fixed

- Repository links in the README and package manifest.

## [0.1.0] - 2026-12-04

### Added

- Generate code with Claude Code (`claude -p`) and keep it hidden until you type.
- Load code from the clipboard.
- Reveal code with any key, including Enter, Tab and Backspace.
- Status bar progress with pause / resume.
- `fakeIt.charsPerKey` and `fakeIt.claudePath` settings.
- Support for macOS, Windows and Linux, with platform-specific shortcuts.
