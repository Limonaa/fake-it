import * as vscode from 'vscode';
import { notify } from './notify';

const FOCUSED_CONTEXT_KEY = 'fakeIt.promptFocused';
const SUBMIT_KEY = process.platform === 'darwin' ? 'Cmd+Enter' : 'Ctrl+Enter';

/**
 * A temporary editor tab for writing a prompt of any length, including
 * multi-line task descriptions. Submitting closes the tab without saving and
 * returns to the editor the code is meant for.
 */
export class PromptEditor implements vscode.Disposable {
  private document: vscode.TextDocument | undefined;
  private target: vscode.TextEditor | undefined;
  private resolve: ((prompt: string | undefined) => void) | undefined;
  private readonly disposables: vscode.Disposable[];

  constructor() {
    this.disposables = [
      vscode.window.onDidChangeActiveTextEditor(editor => this.updateFocus(editor)),
      vscode.workspace.onDidCloseTextDocument(document => {
        if (document === this.document) {
          this.finish(undefined);
        }
      }),
    ];
  }

  /**
   * Opens the prompt tab and resolves with the prompt once it is submitted, or
   * with undefined if it is cancelled or closed.
   */
  async ask(): Promise<string | undefined> {
    if (this.document) {
      await vscode.window.showTextDocument(this.document);
      return undefined;
    }

    this.target = vscode.window.activeTextEditor;
    this.document = await vscode.workspace.openTextDocument({ language: 'plaintext', content: '' });
    const prompt = new Promise<string | undefined>(resolve => (this.resolve = resolve));
    await vscode.window.showTextDocument(this.document, { preview: false });
    notify(`Write the prompt, then press ${SUBMIT_KEY}`);
    return prompt;
  }

  async submit(): Promise<void> {
    const text = this.document?.getText().trim();
    await this.close();
    this.finish(text || undefined);
  }

  async cancel(): Promise<void> {
    await this.close();
    this.finish(undefined);
  }

  dispose(): void {
    this.finish(undefined);
    this.disposables.forEach(disposable => disposable.dispose());
  }

  /* Closes the prompt tab without a "save changes?" question and goes back to the target editor. */
  private async close(): Promise<void> {
    const document = this.document;
    this.document = undefined;
    if (document && vscode.window.activeTextEditor?.document === document) {
      await vscode.commands.executeCommand('workbench.action.revertAndCloseActiveEditor');
    }
    if (this.target && !this.target.document.isClosed) {
      await vscode.window.showTextDocument(this.target.document, this.target.viewColumn);
    }
    this.target = undefined;
  }

  private finish(prompt: string | undefined): void {
    this.document = undefined;
    this.resolve?.(prompt);
    this.resolve = undefined;
    this.updateFocus(vscode.window.activeTextEditor);
  }

  private updateFocus(editor: vscode.TextEditor | undefined): void {
    const focused = editor !== undefined && editor.document === this.document;
    void vscode.commands.executeCommand('setContext', FOCUSED_CONTEXT_KEY, focused);
  }
}
