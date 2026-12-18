import * as vscode from 'vscode';
import { generateCode } from './claude';
import { getBackspaceDeletes, getClaudePath, getDiscreetMode, getRemoveComments } from './config';
import { extractCode } from './extractCode';
import { notify } from './notify';
import { PromptEditor } from './prompt';
import { CANCEL_COMMAND, Spinner } from './spinner';
import { stripComments } from './stripComments';
import { GhostTyper } from './typer';

export function activate(context: vscode.ExtensionContext): void {
  const typer = new GhostTyper();
  const promptEditor = new PromptEditor();
  const spinner = new Spinner();

  /* While code is being revealed, a key press reveals the next chunk instead of running `fallback`. */
  const revealOr = (fallback: string) => (args: unknown) =>
    typer.isTyping ? typer.typeNext() : vscode.commands.executeCommand(fallback, args);

  const load = (text: string): void => {
    const code = extractCode(text);
    typer.load(code);
    notify('Start typing');
  };

  context.subscriptions.push(
    typer,
    promptEditor,
    spinner,

    // Every printable key press in an editor goes through the built-in `type` command.
    vscode.commands.registerCommand('type', revealOr('default:type')),
    // Dead keys (e.g. " on US-International) and the macOS accent menu use these instead.
    vscode.commands.registerCommand('replacePreviousChar', revealOr('default:replacePreviousChar')),
    vscode.commands.registerCommand('compositionType', revealOr('default:compositionType')),

    // Enter and Tab bypass `type`; they are bound to this command instead.
    vscode.commands.registerCommand('fakeIt.next', () => typer.typeNext()),
    vscode.commands.registerCommand('fakeIt.backspace', () =>
      getBackspaceDeletes() ? typer.deletePrevious() : typer.typeNext()
    ),
    vscode.commands.registerCommand('fakeIt.toggle', () => typer.toggle()),
    vscode.commands.registerCommand('fakeIt.stop', () => typer.stop()),
    vscode.commands.registerCommand('fakeIt.restart', () => {
      if (!typer.hasCode) {
        vscode.window.showWarningMessage('Fake It: there is no code to restart. Generate or load some first.');
        return;
      }
      typer.restart();
      notify('Start typing');
    }),
    vscode.commands.registerCommand('fakeIt.loadClipboard', () => loadFromClipboard(load)),
    vscode.commands.registerCommand('fakeIt.generate', async () => {
      typer.stop(); // keys typed into the prompt must not reveal code
      return generateFromPrompt(await promptEditor.ask(), spinner, load);
    }),
    vscode.commands.registerCommand('fakeIt.generateFromClipboard', async () => {
      const prompt = (await vscode.env.clipboard.readText()).trim();
      if (!prompt) {
        vscode.window.showWarningMessage('Fake It: the clipboard is empty.');
        return;
      }
      typer.stop();
      return generateFromPrompt(prompt, spinner, load);
    }),
    vscode.commands.registerCommand(CANCEL_COMMAND, () => spinner.cancel()),
    vscode.commands.registerCommand('fakeIt.submitPrompt', () => promptEditor.submit()),
    vscode.commands.registerCommand('fakeIt.cancelPrompt', () => promptEditor.cancel()),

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

async function generateFromPrompt(
  prompt: string | undefined,
  spinner: Spinner,
  load: (text: string) => void
): Promise<void> {
  if (!prompt) {
    return;
  }

  try {
    const generate = (token: vscode.CancellationToken) =>
      generateCode({
        prompt: withEditorContext(prompt),
        claudePath: getClaudePath(),
        cwd: workspaceRoot(),
        token,
      });
    // In discreet mode only a small spinning icon in the status bar shows that Claude is working.
    const code = getDiscreetMode()
      ? await spinner.run(generate)
      : await vscode.window.withProgress(
          { location: vscode.ProgressLocation.Notification, title: 'Fake It: Claude is writing code…', cancellable: true },
          (_progress, token) => generate(token)
        );
    load(cleanUp(code));
  } catch (error) {
    if (error instanceof vscode.CancellationError) {
      return;
    }
    const message = error instanceof Error ? error.message : String(error);
    vscode.window.showErrorMessage(`Fake It: ${message}`);
  }
}

/* Removes comments Claude may have added despite being asked not to. */
function cleanUp(answer: string): string {
  const code = extractCode(answer);
  const languageId = vscode.window.activeTextEditor?.document.languageId;
  return getRemoveComments() && languageId ? stripComments(code, languageId) : code;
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
