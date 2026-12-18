import * as vscode from 'vscode';

const SECTION = 'fakeIt';

function config(): vscode.WorkspaceConfiguration {
  return vscode.workspace.getConfiguration(SECTION);
}

export function getCharsPerKey(): number {
  const value = config().get<number>('charsPerKey', 1);
  return Math.max(1, Math.floor(value));
}

export function getGroupWhitespace(): boolean {
  return config().get<boolean>('groupWhitespace', true);
}

export function getRemoveComments(): boolean {
  return config().get<boolean>('removeComments', true);
}

export function getAutoClosePairs(): boolean {
  return config().get<boolean>('autoClosePairs', true);
}

export function getBackspaceDeletes(): boolean {
  return config().get<boolean>('backspaceDeletes', true);
}

export function getShowProgress(): boolean {
  return config().get<boolean>('showProgress', true);
}

export function getDiscreetMode(): boolean {
  return config().get<boolean>('discreetMode', true);
}

export function getClaudePath(): string {
  return config().get<string>('claudePath')?.trim() || 'claude';
}

export function getTypos(): boolean {
  return config().get<boolean>('typos', false);
}

/* Chance, from 0 to 1, that a letter or digit is mistyped first. */
export function getTypoChance(): number {
  const percent = config().get<number>('typoChance', 3);
  return Math.min(100, Math.max(0, percent)) / 100;
}
