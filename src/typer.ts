import * as vscode from 'vscode';
import { nextChunkEnd, previousChunkStart } from './chunking';
import { getAutoClosePairs, getCharsPerKey, getGroupWhitespace, getShowProgress } from './config';
import { notify } from './notify';
import { findPairs } from './pairs';

const CONTEXT_KEY = 'fakeIt.active';
const NO_UNDO_STOPS = { undoStopBefore: false, undoStopAfter: false };

/**
 * Holds a piece of code and reveals it in the active editor a few characters
 * at a time, one chunk per key press.
 */
export class GhostTyper implements vscode.Disposable {
  private buffer = '';
  private position = 0;
  /* Opening bracket/quote index -> index of its closing character. */
  private pairs = new Map<number, number>();
  /* Closing characters already shown ahead of the cursor, waiting to be "typed over". */
  private readonly pendingClosers = new Set<number>();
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
    this.pairs = getAutoClosePairs() ? findPairs(code) : new Map();
    this.pendingClosers.clear();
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
    while (this.position < end) {
      const revealed = await this.revealAt(editor, this.position, end);
      if (revealed === 0) {
        return;
      }
      this.position += revealed;
    }
    editor.revealRange(editor.selection);

    if (this.hasRemaining) {
      this.updateStatusBar();
    } else {
      this.setActive(false);
      notify('Everything done');
    }
  }

  /**
   * Reveals the code starting at `index` (but not past `end`) and returns how
   * many characters were revealed, or 0 if the edit failed. Brackets and
   * quotes behave like the editor's auto-closing: the opening character brings
   * its closing one along, and the closing one is later typed over.
   */
  private async revealAt(editor: vscode.TextEditor, index: number, end: number): Promise<number> {
    const char = this.buffer[index];

    if (this.pendingClosers.delete(index)) {
      if (charAfterCursor(editor) === char) {
        moveCursor(editor, 1);
        return 1;
      }
      return (await insertAtCursor(editor, char)) ? 1 : 0;
    }

    const closer = this.pairs.get(index);
    if (closer !== undefined) {
      if (!(await insertAtCursor(editor, char + this.buffer[closer]))) {
        return 0;
      }
      moveCursor(editor, -1);
      this.pendingClosers.add(closer);
      return 1;
    }

    // Plain text: everything up to the next bracket, quote or pending closer.
    let stop = index + 1;
    while (stop < end && !this.pairs.has(stop) && !this.pendingClosers.has(stop)) {
      stop++;
    }
    return (await insertAtCursor(editor, this.buffer.slice(index, stop))) ? stop - index : 0;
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

    if (!(await editor.edit(builder => builder.delete(range), NO_UNDO_STOPS))) {
      return;
    }

    // Deleting an opening bracket or quote also deletes its auto-inserted closing one.
    for (let index = start; index < this.position; index++) {
      const closer = this.pairs.get(index);
      if (closer !== undefined && this.pendingClosers.delete(closer) && charAfterCursor(editor) === this.buffer[closer]) {
        await editor.edit(builder => builder.delete(rangeAfterCursor(editor, 1)), NO_UNDO_STOPS);
      }
    }

    this.position = start;
    this.updateStatusBar();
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

function insertAtCursor(editor: vscode.TextEditor, text: string): Thenable<boolean> {
  return editor.edit(builder => builder.insert(editor.selection.active, text), NO_UNDO_STOPS);
}

function rangeAfterCursor(editor: vscode.TextEditor, length: number): vscode.Range {
  const { document, selection } = editor;
  const end = document.positionAt(document.offsetAt(selection.active) + length);
  return new vscode.Range(selection.active, end);
}

function charAfterCursor(editor: vscode.TextEditor): string {
  return editor.document.getText(rangeAfterCursor(editor, 1));
}

function moveCursor(editor: vscode.TextEditor, offset: number): void {
  const { document, selection } = editor;
  const position = document.positionAt(document.offsetAt(selection.active) + offset);
  editor.selection = new vscode.Selection(position, position);
}
