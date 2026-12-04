import * as vscode from 'vscode';
import { nextChunkEnd } from './chunking';
import { getCharsPerKey, getGroupWhitespace } from './config';

const CONTEXT_KEY = 'fakeIt.active';

/**
 * Holds a piece of code and reveals it in the active editor a few characters
 * at a time, one chunk per key press.
 */
export class GhostTyper implements vscode.Disposable {
  private buffer = '';
  private position = 0;
  private active = false;
  private queue: Promise<void> = Promise.resolve();
  private readonly statusBar: vscode.StatusBarItem;

  constructor() {
    this.statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    this.statusBar.command = 'fakeIt.toggle';
    this.statusBar.tooltip = 'Fake It: click to pause or resume';
  }

  /* True while key presses should reveal code instead of typing normally. */
  get isTyping(): boolean {
    return this.active && this.hasRemaining;
  }

  private get hasRemaining(): boolean {
    return this.position < this.buffer.length;
  }

  load(code: string): void {
    this.buffer = code;
    this.position = 0;
    this.setActive(true);
  }

  toggle(): void {
    if (this.hasRemaining) {
      this.setActive(!this.active);
    }
  }

  stop(): void {
    this.setActive(false);
  }

  /* Queues the next chunk so that fast key presses never interleave edits. */
  typeNext(): Promise<void> {
    this.queue = this.queue
      .then(() => this.insertNextChunk())
      .catch(error => console.error('[fake-it] Failed to insert text:', error));
    return this.queue;
  }

  dispose(): void {
    this.statusBar.dispose();
  }

  private async insertNextChunk(): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (!editor || !this.isTyping) {
      return;
    }

    const end = nextChunkEnd(this.buffer, this.position, getCharsPerKey(), getGroupWhitespace());
    const chunk = this.buffer.slice(this.position, end);
    const applied = await editor.edit(
      builder => builder.insert(editor.selection.active, chunk),
      { undoStopBefore: false, undoStopAfter: false }
    );
    if (!applied) {
      return;
    }

    this.position += chunk.length;
    editor.revealRange(editor.selection);

    if (this.hasRemaining) {
      this.updateStatusBar();
    } else {
      this.setActive(false);
      vscode.window.showInformationMessage('Fake It: all code has been typed.');
    }
  }

  private setActive(active: boolean): void {
    this.active = active;
    void vscode.commands.executeCommand('setContext', CONTEXT_KEY, active);
    this.updateStatusBar();
  }

  private updateStatusBar(): void {
    if (!this.hasRemaining) {
      this.statusBar.hide();
      return;
    }
    const percent = Math.floor((this.position / this.buffer.length) * 100);
    this.statusBar.text = this.active
      ? `$(keyboard) Fake It: ${percent}%`
      : `$(debug-pause) Fake It: ${percent}% (paused)`;
    this.statusBar.show();
  }
}
