import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PromptEditor } from '../src/prompt';
import { mock, Position, type MockTextEditor } from './mocks/vscode';

const flush = () => new Promise(resolve => setImmediate(resolve));

let promptEditor: PromptEditor;
let target: MockTextEditor;

beforeEach(async () => {
  mock.reset();
  target = await mock.openEditor('existing code', 'python', { fsPath: '/work/main.py' });
  promptEditor = new PromptEditor();
});

afterEach(() => promptEditor.dispose());

/* Opens the prompt tab and returns it together with the pending answer. */
async function openPrompt(): Promise<{ answer: Promise<string | undefined>; tab: MockTextEditor }> {
  const answer = promptEditor.ask();
  await flush();
  return { answer, tab: mock.state.activeEditor! };
}

async function write(tab: MockTextEditor, text: string): Promise<void> {
  await tab.edit(builder => builder.insert(new Position(0, 0), text));
}

describe('PromptEditor: the prompt tab', () => {
  it('opens a new, empty plain-text tab and focuses it', async () => {
    const { tab } = await openPrompt();
    expect(tab).not.toBe(target);
    expect(tab.document.getText()).toBe('');
    expect(tab.document.languageId).toBe('plaintext');
    expect(tab.document.isUntitled).toBe(true);
  });

  it('tells how to send the prompt', async () => {
    await openPrompt();
    expect(mock.state.statusBarMessages.map(message => message.text)).toContain(
      `Write the prompt, then press ${process.platform === 'darwin' ? 'Cmd' : 'Ctrl'}+Enter`
    );
  });

  it('sets fakeIt.promptFocused while the prompt tab is focused, for the Ctrl+Enter / Esc shortcuts', async () => {
    const { tab } = await openPrompt();
    expect(mock.context('fakeIt.promptFocused')).toBe(true);

    mock.setActiveEditor(target);
    expect(mock.context('fakeIt.promptFocused')).toBe(false);

    mock.setActiveEditor(tab);
    expect(mock.context('fakeIt.promptFocused')).toBe(true);
  });
});

describe('PromptEditor: sending the prompt', () => {
  it('resolves with the whole multi-line prompt, trimmed', async () => {
    const { answer, tab } = await openPrompt();
    const prompt = 'Task 1:\n' + 'Write a function that '.repeat(40) + '\nreturns 42.';
    await write(tab, `\n  ${prompt}  \n\n`);
    await promptEditor.submit();
    await expect(answer).resolves.toBe(prompt);
  });

  it('closes the prompt tab without saving and goes back to the file the code is for', async () => {
    const { tab } = await openPrompt();
    await write(tab, 'make a sum function');
    await promptEditor.submit();
    expect(tab.document.isClosed).toBe(true);
    expect(mock.state.activeEditor).toBe(target);
    expect(mock.executedIds()).toContain('workbench.action.revertAndCloseActiveEditor');
    expect(mock.context('fakeIt.promptFocused')).toBe(false);
  });

  it('goes back to the column of the target editor', async () => {
    target.viewColumn = 2;
    const showTextDocument = vi.spyOn((await import('./mocks/vscode')).window, 'showTextDocument');
    const { tab } = await openPrompt();
    await write(tab, 'x');
    await promptEditor.submit();
    expect(showTextDocument).toHaveBeenLastCalledWith(target.document, 2);
  });

  it('resolves with undefined for an empty prompt', async () => {
    const { answer, tab } = await openPrompt();
    await write(tab, '  \n\t\n ');
    await promptEditor.submit();
    await expect(answer).resolves.toBeUndefined();
  });

  it('works when no file was open', async () => {
    mock.closeEditor(target);
    const { answer, tab } = await openPrompt();
    await write(tab, 'hello');
    await promptEditor.submit();
    await expect(answer).resolves.toBe('hello');
    expect(mock.state.activeEditor).toBeUndefined();
  });

  it('does not reopen the target file if it was closed in the meantime', async () => {
    const { answer, tab } = await openPrompt();
    mock.closeEditor(target);
    mock.setActiveEditor(tab);
    await write(tab, 'hello');
    await promptEditor.submit();
    await expect(answer).resolves.toBe('hello');
    expect(mock.state.editors).toEqual([]);
  });
});

describe('PromptEditor: cancelling', () => {
  it('resolves with undefined and closes the tab on Esc (cancel)', async () => {
    const { answer, tab } = await openPrompt();
    await write(tab, 'never mind');
    await promptEditor.cancel();
    await expect(answer).resolves.toBeUndefined();
    expect(tab.document.isClosed).toBe(true);
    expect(mock.state.activeEditor).toBe(target);
    expect(mock.context('fakeIt.promptFocused')).toBe(false);
  });

  it('resolves with undefined when the tab is closed by hand', async () => {
    const { answer, tab } = await openPrompt();
    await write(tab, 'draft');
    mock.closeEditor(tab);
    await expect(answer).resolves.toBeUndefined();
  });

  it('resolves with undefined when the extension shuts down', async () => {
    const { answer } = await openPrompt();
    promptEditor.dispose();
    await expect(answer).resolves.toBeUndefined();
  });
});

describe('PromptEditor: asking again', () => {
  it('focuses the prompt tab that is already open instead of opening a second one', async () => {
    const { answer: first, tab } = await openPrompt();
    mock.setActiveEditor(target);

    const second = promptEditor.ask();
    await expect(second).resolves.toBeUndefined();
    expect(mock.state.activeEditor).toBe(tab);
    expect(mock.state.editors.filter(editor => editor.document.isUntitled)).toHaveLength(1);

    await write(tab, 'still the first prompt');
    await promptEditor.submit();
    await expect(first).resolves.toBe('still the first prompt');
  });

  it('opens a fresh prompt tab after the previous one was sent', async () => {
    const { tab: firstTab } = await openPrompt();
    await write(firstTab, 'one');
    await promptEditor.submit();

    const { answer, tab } = await openPrompt();
    expect(tab).not.toBe(firstTab);
    expect(tab.document.getText()).toBe('');
    await write(tab, 'two');
    await promptEditor.submit();
    await expect(answer).resolves.toBe('two');
  });
});

describe('PromptEditor: platform-specific shortcut', () => {
  const originalPlatform = Object.getOwnPropertyDescriptor(process, 'platform')!;
  afterEach(() => Object.defineProperty(process, 'platform', originalPlatform));

  it.each([
    ['darwin', 'Cmd+Enter'],
    ['win32', 'Ctrl+Enter'],
    ['linux', 'Ctrl+Enter'],
  ] as const)('names the right key on %s', async (platform, key) => {
    Object.defineProperty(process, 'platform', { ...originalPlatform, value: platform });
    vi.resetModules();
    const vscode = await import('./mocks/vscode');
    const { PromptEditor: FreshPromptEditor } = await import('../src/prompt');
    vscode.mock.reset();
    const editor = new FreshPromptEditor();
    void editor.ask();
    await flush();
    expect(vscode.mock.state.statusBarMessages.map(message => message.text)).toContain(`Write the prompt, then press ${key}`);
    editor.dispose();
  });
});
