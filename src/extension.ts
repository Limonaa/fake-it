import * as vscode from 'vscode';
import { generateCode } from './claude';
import { getBackspaceDeletes, getClaudePath, getDiscreetMode } from './config';
import { extractCode } from './extractCode';
import { notify } from './notify';
import { GhostTyper } from './typer';

export function activate(context: vscode.ExtensionContext): void {
  const typer = new GhostTyper();

  const load = (text: string): void => {
    const code = extractCode(text);
    typer.load(code);
    notify('Start typing');
  };

  context.subscriptions.push(
    typer,

    // Every printable key press in an editor goes through the built-in `type` command.
    vscode.commands.registerCommand('type', (args: { text: string }) =>
      typer.isTyping ? typer.typeNext() : vscode.commands.executeCommand('default:type', args)
    ),

    // Enter and Tab bypass `type`; they are bound to this command instead.
    vscode.commands.registerCommand('fakeIt.next', () => typer.typeNext()),
    vscode.commands.registerCommand('fakeIt.backspace', () =>
      getBackspaceDeletes() ? typer.deletePrevious() : typer.typeNext()
    ),
    vscode.commands.registerCommand('fakeIt.toggle', () => typer.toggle()),
    vscode.commands.registerCommand('fakeIt.stop', () => typer.stop()),
    vscode.commands.registerCommand('fakeIt.loadClipboard', () => loadFromClipboard(load)),
    vscode.commands.registerCommand('fakeIt.generate', () => generateFromPrompt(load)),

    vscode.workspace.onDidChangeConfiguration(event => {
      if (event.affectsConfiguration('fakeIt.showProgress')) {
        typer.refreshStatusBar();
      }
    })
  );
}

export function deactivate(): void {}

async function loadFromClipboard(load: (text: string) => void): Promise<void> {
  const text = await vscode.env.clipboard.readText();
  if (!text.trim()) {
    vscode.window.showWarningMessage('Fake It: the clipboard is empty.');
    return;
  }
  await vscode.env.clipboard.writeText('');
  load(text);
}

async function generateFromPrompt(load: (text: string) => void): Promise<void> {
  const prompt = await vscode.window.showInputBox({
    title: 'Fake It: Generate Code with Claude',
    prompt: 'Describe the code to write. Nothing is shown until you start typing.',
    placeHolder: 'e.g. Solve task 1 from tasks.txt',
    ignoreFocusOut: true,
  });
  if (!prompt?.trim()) {
    return;
  }

  try {
    // In discreet mode only a small spinner in the status bar shows that Claude is working.
    const discreet = getDiscreetMode();
    const code = await vscode.window.withProgress(
      {
        location: discreet ? vscode.ProgressLocation.Window : vscode.ProgressLocation.Notification,
        title: discreet ? undefined : 'Fake It: Claude is writing code…',
        cancellable: !discreet,
      },
      (_progress, token) =>
        generateCode({
          prompt: withEditorContext(prompt),
          claudePath: getClaudePath(),
          cwd: workspaceRoot(),
          token,
        })
    );
    load(code);
  } catch (error) {
    if (error instanceof vscode.CancellationError) {
      return;
    }
    const message = error instanceof Error ? error.message : String(error);
    vscode.window.showErrorMessage(`Fake It: ${message}`);
  }
}

/* Tells Claude which file and language the code is meant for. */
function withEditorContext(prompt: string): string {
  const document = vscode.window.activeTextEditor?.document;
  if (!document) {
    return prompt;
  }
  const file = vscode.workspace.asRelativePath(document.uri);
  return `${prompt}\n\n(The code will be inserted into ${file}, language: ${document.languageId}.)`;
}

function workspaceRoot(): string | undefined {
  const document = vscode.window.activeTextEditor?.document;
  const folder = document && vscode.workspace.getWorkspaceFolder(document.uri);
  return (folder ?? vscode.workspace.workspaceFolders?.[0])?.uri.fsPath;
}
