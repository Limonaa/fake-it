import * as vscode from 'vscode';
import { nextChunkEnd, previousChunkStart } from './chunking';
import { getCharsPerKey, getGroupWhitespace, getShowProgress } from './config';
import { notify } from './notify';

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

  /* Reveals the next chunk of code. */
  typeNext(): Promise<void> {
    return this.enqueue(() => this.insertNextChunk());
  }

  /* Removes the last revealed chunk and moves the buffer back, like a real Backspace. */
  deletePrevious(): Promise<void> {
    return this.enqueue(() => this.removePreviousChunk());
  }

  /* Runs edits one after another so that fast key presses never interleave. */
  private enqueue(edit: () => Promise<void>): Promise<void> {
    this.queue = this.queue
      .then(edit)
      .catch(error => console.error('[fake-it] Failed to edit text:', error));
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
      notify('Everything done');
    }
  }

  private async removePreviousChunk(): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (!editor || !this.active) {
      return;
    }

    const start = previousChunkStart(this.buffer, this.position, getGroupWhitespace());
    const expected = this.buffer.slice(start, this.position);
    const range = this.rangeBeforeCursor(editor, expected);

    // If the text before the cursor is not the code we revealed (the cursor was
    // moved, text is selected, nothing was revealed yet), behave like a normal Backspace.
    if (!range) {
      await vscode.commands.executeCommand('deleteLeft');
      return;
    }

    const applied = await editor.edit(
      builder => builder.delete(range),
      { undoStopBefore: false, undoStopAfter: false }
    );
    if (applied) {
      this.position = start;
      this.updateStatusBar();
    }
  }

  /**
   * Returns the range right before the cursor that holds `expected`, or
   * undefined if the document does not contain it there. The buffer always uses
   * `\n`, while the document may use `\r\n`, so line breaks are compared loosely.
   */
  private rangeBeforeCursor(editor: vscode.TextEditor, expected: string): vscode.Range | undefined {
    const { document, selection } = editor;
    if (!expected || !selection.isEmpty) {
      return undefined;
    }

    const lineBreaks = expected.split('\n').length - 1;
    const extraPerLineBreak = document.eol === vscode.EndOfLine.CRLF ? 1 : 0;
    const length = expected.length + lineBreaks * extraPerLineBreak;
    const endOffset = document.offsetAt(selection.active);
    if (endOffset < length) {
      return undefined;
    }

    const range = new vscode.Range(document.positionAt(endOffset - length), selection.active);
    const actual = document.getText(range).replace(/\r\n/g, '\n');
    return actual === expected ? range : undefined;
  }

  private setActive(active: boolean): void {
    this.active = active;
    void vscode.commands.executeCommand('setContext', CONTEXT_KEY, active);
    this.updateStatusBar();
  }

  /* Re-applies the status bar visibility, e.g. after the progress setting changed. */
  refreshStatusBar(): void {
    this.updateStatusBar();
  }

  private updateStatusBar(): void {
    if (!this.hasRemaining || !getShowProgress()) {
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
