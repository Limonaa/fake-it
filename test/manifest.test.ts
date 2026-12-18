import * as fs from 'fs';
import * as path from 'path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { activate } from '../src/extension';
import { commands, mock } from './mocks/vscode';

vi.mock('../src/claude', () => ({ generateCode: vi.fn() }));

const root = path.join(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');

interface Keybinding {
  key: string;
  mac?: string;
  linux?: string;
  command: string;
  when?: string;
}

const keybindings: Keybinding[] = manifest.contributes.keybindings;
const settings: Record<string, { type: string; default: unknown; minimum?: number; maximum?: number }> =
  manifest.contributes.configuration.properties;

function binding(command: string, key?: string): Keybinding {
  const found = keybindings.find(other => other.command === command && (key === undefined || other.key === key));
  expect(found, `${command} ${key ?? ''}`).toBeDefined();
  return found!;
}

let registered: Set<string>;

beforeEach(async () => {
  mock.reset();
  activate({ subscriptions: [] } as never);
  registered = new Set(await commands.getCommands());
});

describe('package.json: commands', () => {
  it('every command in the Command Palette is implemented', () => {
    for (const { command } of manifest.contributes.commands) {
      expect(registered, command).toContain(command);
    }
  });

  it('lists the user-facing commands under "Fake It"', () => {
    expect(manifest.contributes.commands.map((command: { command: string }) => command.command).sort()).toEqual([
      'fakeIt.generate',
      'fakeIt.generateFromClipboard',
      'fakeIt.loadClipboard',
      'fakeIt.restart',
      'fakeIt.stop',
      'fakeIt.toggle',
    ]);
    for (const command of manifest.contributes.commands) {
      expect(command.category).toBe('Fake It');
    }
  });

  it('every shortcut runs a command the extension implements', () => {
    for (const { command } of keybindings) {
      expect(registered, command).toContain(command);
    }
  });

  it('shortcuts only depend on context keys the extension sets', () => {
    const keys = new Set(keybindings.flatMap(({ when }) => when?.match(/fakeIt\.\w+/g) ?? []));
    expect(keys).toEqual(new Set(['fakeIt.active', 'fakeIt.promptFocused']));
  });
});

describe('package.json: shortcuts (README table)', () => {
  it('Enter and Tab reveal code only while typing', () => {
    expect(binding('fakeIt.next', 'enter').when).toBe('editorTextFocus && fakeIt.active');
    expect(binding('fakeIt.next', 'tab').when).toBe('editorTextFocus && fakeIt.active');
  });

  it('Backspace is handled only while typing', () => {
    expect(binding('fakeIt.backspace')).toMatchObject({ key: 'backspace', when: 'editorTextFocus && fakeIt.active' });
  });

  it('Esc stops typing, but not while the prompt tab is focused', () => {
    expect(binding('fakeIt.stop')).toMatchObject({ key: 'escape', when: 'editorTextFocus && fakeIt.active && !fakeIt.promptFocused' });
  });

  it('pause / resume: Cmd+Alt+T on macOS, Ctrl+Alt+T on Windows, Ctrl+Alt+Shift+T on Linux (where Ctrl+Alt+T opens a terminal)', () => {
    expect(binding('fakeIt.toggle')).toMatchObject({ key: 'ctrl+alt+t', mac: 'cmd+alt+t', linux: 'ctrl+alt+shift+t' });
  });

  it('generate: Cmd+Alt+G / Ctrl+Alt+G', () => {
    expect(binding('fakeIt.generate')).toMatchObject({ key: 'ctrl+alt+g', mac: 'cmd+alt+g' });
    expect(binding('fakeIt.generate').when).toContain('!fakeIt.promptFocused');
  });

  it('load from clipboard: Cmd+Alt+V / Ctrl+Alt+V', () => {
    expect(binding('fakeIt.loadClipboard')).toMatchObject({ key: 'ctrl+alt+v', mac: 'cmd+alt+v' });
  });

  it('restart: Cmd+Alt+R / Ctrl+Alt+R', () => {
    expect(binding('fakeIt.restart')).toMatchObject({ key: 'ctrl+alt+r', mac: 'cmd+alt+r' });
  });

  it('send the prompt with Cmd+Enter / Ctrl+Enter, cancel it with Esc, only in the prompt tab', () => {
    expect(binding('fakeIt.submitPrompt')).toMatchObject({ key: 'ctrl+enter', mac: 'cmd+enter', when: 'fakeIt.promptFocused' });
    const cancel = binding('fakeIt.cancelPrompt');
    expect(cancel.key).toBe('escape');
    expect(cancel.when).toMatch(/^fakeIt\.promptFocused/);
    // Esc should still close the suggestion list or the find widget first.
    expect(cancel.when).toContain('!suggestWidgetVisible');
    expect(cancel.when).toContain('!findWidgetVisible');
  });
});

describe('package.json: settings', () => {
  it('has the documented settings', () => {
    expect(Object.keys(settings).sort()).toEqual([
      'fakeIt.autoClosePairs',
      'fakeIt.backspaceDeletes',
      'fakeIt.charsPerKey',
      'fakeIt.claudePath',
      'fakeIt.discreetMode',
      'fakeIt.groupWhitespace',
      'fakeIt.removeComments',
      'fakeIt.showProgress',
      'fakeIt.typoChance',
      'fakeIt.typos',
    ]);
  });

  it('limits the number of characters per key press to 1–50', () => {
    expect(settings['fakeIt.charsPerKey']).toMatchObject({ type: 'integer', default: 1, minimum: 1, maximum: 50 });
  });

  it('limits the typo chance to 1–50 %', () => {
    expect(settings['fakeIt.typoChance']).toMatchObject({ type: 'number', default: 3, minimum: 1, maximum: 50 });
  });

  it('documents every setting in the README with the same default', () => {
    for (const [name, schema] of Object.entries(settings)) {
      const row = readme.split('\n').find(line => line.startsWith(`| \`${name}\` |`));
      expect(row, name).toBeDefined();
      expect(row, name).toContain(`| \`${String(schema.default)}\` |`);
    }
  });
});

describe('package.json: release', () => {
  it('the CHANGELOG has an entry for the current version', () => {
    const latest = changelog.match(/^## \[([^\]]+)\]/m)?.[1];
    expect(latest).toBe(manifest.version);
  });

  it('the README installs the current version', () => {
    const versions = [...readme.matchAll(/fake-it-till-u-type-it-(\d+\.\d+\.\d+)\.vsix/g)].map(match => match[1]);
    expect(versions.length).toBeGreaterThan(0);
    expect(new Set(versions)).toEqual(new Set([manifest.version]));
  });

  it('starts from the compiled extension entry point', () => {
    expect(manifest.main).toBe('./out/extension.js');
    expect(fs.existsSync(path.join(root, 'src/extension.ts'))).toBe(true);
  });
});
