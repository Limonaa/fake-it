# Change Log

All notable changes to this extension are documented in this file, following [Keep a Changelog](https://keepachangelog.com/).

## [0.1.1]

### Added

- `fakeIt.groupWhitespace` setting (on by default): indentation and other runs of spaces or tabs are revealed with a single key press.

### Changed

- `fakeIt.charsPerKey` now defaults to 1, so each key press reveals one character.

### Fixed

- Repository links in the README and package manifest.

## [0.1.0]

### Added

- Generate code with Claude Code (`claude -p`) and keep it hidden until you type.
- Load code from the clipboard.
- Reveal code with any key, including Enter, Tab and Backspace.
- Status bar progress with pause / resume.
- `fakeIt.charsPerKey` and `fakeIt.claudePath` settings.
- Support for macOS, Windows and Linux, with platform-specific shortcuts.
