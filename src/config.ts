import * as vscode from 'vscode';

const SECTION = 'fakeIt';

function config(): vscode.WorkspaceConfiguration {
  return vscode.workspace.getConfiguration(SECTION);
}

export function getCharsPerKey(): number {
  const value = config().get<number>('charsPerKey', 1);
  return Math.max(1, Math.floor(value));
}

export function getClaudePath(): string {
  return config().get<string>('claudePath')?.trim() || 'claude';
}
