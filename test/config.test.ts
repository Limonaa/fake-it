import { beforeEach, describe, expect, it } from 'vitest';
import * as config from '../src/config';
import { mock } from './mocks/vscode';

beforeEach(() => mock.reset());

describe('settings: defaults', () => {
  it('match the defaults in the README and package.json', () => {
    expect(config.getCharsPerKey()).toBe(1);
    expect(config.getGroupWhitespace()).toBe(true);
    expect(config.getRemoveComments()).toBe(true);
    expect(config.getAutoClosePairs()).toBe(true);
    expect(config.getBackspaceDeletes()).toBe(true);
    expect(config.getTypos()).toBe(false);
    expect(config.getTypoChance()).toBe(0.03);
    expect(config.getDiscreetMode()).toBe(true);
    expect(config.getShowProgress()).toBe(true);
    expect(config.getClaudePath()).toBe('claude');
  });

  it('are the same in the code when package.json provides none', () => {
    mock.state.useManifestDefaults = false;
    expect(config.getCharsPerKey()).toBe(mock.manifestDefaults.get('fakeIt.charsPerKey'));
    expect(config.getGroupWhitespace()).toBe(mock.manifestDefaults.get('fakeIt.groupWhitespace'));
    expect(config.getRemoveComments()).toBe(mock.manifestDefaults.get('fakeIt.removeComments'));
    expect(config.getAutoClosePairs()).toBe(mock.manifestDefaults.get('fakeIt.autoClosePairs'));
    expect(config.getBackspaceDeletes()).toBe(mock.manifestDefaults.get('fakeIt.backspaceDeletes'));
    expect(config.getTypos()).toBe(mock.manifestDefaults.get('fakeIt.typos'));
    expect(config.getTypoChance()).toBe((mock.manifestDefaults.get('fakeIt.typoChance') as number) / 100);
    expect(config.getDiscreetMode()).toBe(mock.manifestDefaults.get('fakeIt.discreetMode'));
    expect(config.getShowProgress()).toBe(mock.manifestDefaults.get('fakeIt.showProgress'));
    expect(config.getClaudePath()).toBe(mock.manifestDefaults.get('fakeIt.claudePath'));
  });
});

describe('settings: user values', () => {
  it('reads boolean settings', () => {
    const toggles: Array<[string, () => boolean]> = [
      ['groupWhitespace', config.getGroupWhitespace],
      ['removeComments', config.getRemoveComments],
      ['autoClosePairs', config.getAutoClosePairs],
      ['backspaceDeletes', config.getBackspaceDeletes],
      ['typos', config.getTypos],
      ['discreetMode', config.getDiscreetMode],
      ['showProgress', config.getShowProgress],
    ];
    for (const [name, get] of toggles) {
      const flipped = !get();
      mock.setSetting(`fakeIt.${name}`, flipped);
      expect(get(), name).toBe(flipped);
    }
  });

  it('reads the number of characters per key press, rounded down and at least 1', () => {
    mock.setSetting('fakeIt.charsPerKey', 4);
    expect(config.getCharsPerKey()).toBe(4);
    mock.setSetting('fakeIt.charsPerKey', 2.9);
    expect(config.getCharsPerKey()).toBe(2);
    mock.setSetting('fakeIt.charsPerKey', 0);
    expect(config.getCharsPerKey()).toBe(1);
    mock.setSetting('fakeIt.charsPerKey', -3);
    expect(config.getCharsPerKey()).toBe(1);
  });

  it('turns the typo percentage into a chance between 0 and 1', () => {
    mock.setSetting('fakeIt.typoChance', 50);
    expect(config.getTypoChance()).toBe(0.5);
    mock.setSetting('fakeIt.typoChance', 250);
    expect(config.getTypoChance()).toBe(1);
    mock.setSetting('fakeIt.typoChance', -10);
    expect(config.getTypoChance()).toBe(0);
  });

  it('reads the Claude path and trims spaces around it', () => {
    mock.setSetting('fakeIt.claudePath', '  /opt/bin/claude  ');
    expect(config.getClaudePath()).toBe('/opt/bin/claude');
  });

  it('falls back to "claude" for an empty Claude path', () => {
    mock.setSetting('fakeIt.claudePath', '');
    expect(config.getClaudePath()).toBe('claude');
    mock.setSetting('fakeIt.claudePath', '   ');
    expect(config.getClaudePath()).toBe('claude');
  });

  it('reads settings live, so changes apply without reloading', () => {
    expect(config.getCharsPerKey()).toBe(1);
    mock.setSetting('fakeIt.charsPerKey', 3);
    expect(config.getCharsPerKey()).toBe(3);
    mock.setSetting('fakeIt.charsPerKey', undefined);
    expect(config.getCharsPerKey()).toBe(1);
  });
});
