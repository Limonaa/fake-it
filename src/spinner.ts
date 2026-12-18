import * as vscode from 'vscode';

export const CANCEL_COMMAND = 'fakeIt.cancelGeneration';

/**
 * A small spinning icon in the status bar, shown while Claude is generating
 * code. Clicking it cancels the generation.
 */
export class Spinner implements vscode.Disposable {
  private readonly item: vscode.StatusBarItem;
  private source: vscode.CancellationTokenSource | undefined;

  constructor() {
    this.item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    this.item.text = '$(loading~spin)';
    this.item.tooltip = 'Generating… Click to cancel.';
    this.item.command = CANCEL_COMMAND;
  }

  /* Shows the spinner until `task` settles; the token is cancelled by a click on it. */
  async run<T>(task: (token: vscode.CancellationToken) => Promise<T>): Promise<T> {
    this.cancel();
    const source = new vscode.CancellationTokenSource();
    this.source = source;
    this.item.show();
    try {
      return await task(source.token);
    } finally {
      if (this.source === source) {
        this.source = undefined;
        this.item.hide();
      }
      source.dispose();
    }
  }

  cancel(): void {
    this.source?.cancel();
  }

  dispose(): void {
    this.cancel();
    this.item.dispose();
  }
}
