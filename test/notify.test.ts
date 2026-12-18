import { beforeEach, describe, expect, it } from 'vitest';
import { notify } from '../src/notify';
import { mock } from './mocks/vscode';

beforeEach(() => mock.reset());

describe('notify (fakeIt.discreetMode)', () => {
  it('shows the message briefly in the status bar in discreet mode (the default)', () => {
    notify('Start typing');
    expect(mock.state.statusBarMessages).toEqual([{ text: 'Start typing', timeout: 3000 }]);
    expect(mock.state.info).toEqual([]);
  });

  it('shows a pop-up notification with the extension name when discreet mode is off', () => {
    mock.setSetting('fakeIt.discreetMode', false);
    notify('Everything done');
    expect(mock.state.info).toEqual(['Fake It: Everything done']);
    expect(mock.state.statusBarMessages).toEqual([]);
  });
});
