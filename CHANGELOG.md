# Change Log

All notable changes to this extension are documented in this file, following [Keep a Changelog](https://keepachangelog.com/).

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
