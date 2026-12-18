import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateCode } from '../src/claude';
import { activate, deactivate } from '../src/extension';
import { CancellationError, commands, mock, Position, ProgressLocation, type CancellationToken, type MockTextEditor } from './mocks/vscode';

vi.mock('../src/claude', () => ({ generateCode: vi.fn() }));
const generate = vi.mocked(generateCode);

const flush = () => new Promise(resolve => setImmediate(resolve));

let context: { subscriptions: Array<{ dispose(): unknown }> };
let editor: MockTextEditor;

beforeEach(async () => {
  mock.reset();
  generate.mockReset();
  generate.mockResolvedValue('answer = 42\n');
  mock.setWorkspaceFolders('/work');
  editor = await mock.openEditor('', 'python', { fsPath: '/work/src/main.py' });
  context = { subscriptions: [] };
  activate(context as never);
});

afterEach(() => {
  context.subscriptions.forEach(disposable => disposable.dispose());
});

const run = (id: string, ...args: unknown[]) => commands.executeCommand(id, ...args);
const text = () => editor.document.getText();
const statusMessages = () => mock.state.statusBarMessages.map(message => message.text);
const progressBar = () => mock.state.statusBarItems[0];
const spinner = () => mock.state.statusBarItems[1];

/* Presses a printable key, which VS Code sends through the `type` command. */
async function typeKey(key = 'x', times = 1): Promise<void> {
  for (let i = 0; i < times; i++) {
    await run('type', { text: key });
  }
}

async function typeUntil(expected: string): Promise<void> {
  for (let i = 0; i < expected.length * 3 && text() !== expected; i++) {
    await typeKey();
  }
}

async function loadFromClipboard(code: string): Promise<void> {
  mock.state.clipboard = code;
  await run('fakeIt.loadClipboard');
}

/* Runs "Generate Code with Claude", writes `prompt` into the prompt tab and sends it. */
async function generateFromPromptTab(prompt: string): Promise<void> {
  const generation = run('fakeIt.generate');
  await flush();
  const tab = mock.state.activeEditor!;
  await tab.edit(builder => builder.insert(new Position(0, 0), prompt));
  await run('fakeIt.submitPrompt');
  await generation;
}

describe('activation', () => {
  it('registers every command and the key handlers', async () => {
    expect(new Set(await commands.getCommands())).toEqual(
      new Set([
        'type',
        'replacePreviousChar',
        'compositionType',
        'fakeIt.next',
        'fakeIt.backspace',
        'fakeIt.toggle',
        'fakeIt.stop',
        'fakeIt.restart',
        'fakeIt.loadClipboard',
        'fakeIt.generate',
        'fakeIt.generateFromClipboard',
        'fakeIt.cancelGeneration',
        'fakeIt.submitPrompt',
        'fakeIt.cancelPrompt',
      ])
    );
  });

  it('cleans everything up when deactivated, giving the keyboard back to VS Code', async () => {
    context.subscriptions.forEach(disposable => disposable.dispose());
    context.subscriptions = [];
    deactivate();
    expect(await commands.getCommands()).toEqual([]);
    expect(Object.values(mock.listenerCounts).every(count => count === 0)).toBe(true);
    expect(mock.state.statusBarItems.every(item => item.disposed)).toBe(true);
  });
});

describe('typing with any key', () => {
  it('types keys normally while there is no code to reveal', async () => {
    await typeKey('a');
    expect(text()).toBe('a');
    expect(mock.state.executed).toContainEqual({ id: 'default:type', args: [{ text: 'a' }] });
  });

  it('reveals the code instead of the pressed key', async () => {
    await loadFromClipboard('print(1)\n');
    await typeKey('z', 5);
    expect(text()).toBe('print');
  });

  it('reveals code with Enter and Tab (fakeIt.next)', async () => {
    await loadFromClipboard('ab');
    await run('fakeIt.next');
    await run('fakeIt.next');
    expect(text()).toBe('ab');
  });

  it('reveals code with dead keys and the macOS accent menu instead of inserting their characters', async () => {
    await loadFromClipboard('abcd');
    await run('compositionType', { text: '"', replacePrevCharCnt: 0, replaceNextCharCnt: 0, positionDelta: 0 });
    await run('replacePreviousChar', { text: 'ë', replaceCharCnt: 1 });
    expect(text()).toBe('ab');
    expect(mock.executedIds('default:')).toEqual([]);
  });

  it('passes dead keys and accents on to VS Code while there is no code to reveal', async () => {
    const compose = { text: '"', replacePrevCharCnt: 0, replaceNextCharCnt: 0, positionDelta: 0 };
    const replace = { text: 'ë', replaceCharCnt: 1 };
    await run('compositionType', compose);
    await run('replacePreviousChar', replace);
    expect(mock.state.executed).toContainEqual({ id: 'default:compositionType', args: [compose] });
    expect(mock.state.executed).toContainEqual({ id: 'default:replacePreviousChar', args: [replace] });
  });

  it('types normally again after everything was typed ("Everything done")', async () => {
    await loadFromClipboard('ab');
    await typeKey('x', 2);
    expect(statusMessages()).toContain('Everything done');
    await typeKey('!');
    expect(text()).toBe('ab!');
  });

  it('types normally after Esc (fakeIt.stop) and reveals code again after Pause/Resume (fakeIt.toggle)', async () => {
    await loadFromClipboard('abc');
    await typeKey();
    await run('fakeIt.stop');
    expect(mock.context('fakeIt.active')).toBe(false);
    await typeKey('!');
    expect(text()).toBe('a!');
    await run('fakeIt.toggle');
    await typeKey();
    expect(text()).toBe('a!b');
  });
});

describe('Backspace (fakeIt.backspace)', () => {
  it('deletes the last revealed character by default', async () => {
    await loadFromClipboard('abc');
    await typeKey('x', 2);
    await run('fakeIt.backspace');
    expect(text()).toBe('a');
    await typeKey();
    expect(text()).toBe('ab');
  });

  it('reveals the next chunk like any other key when fakeIt.backspaceDeletes is off', async () => {
    mock.setSetting('fakeIt.backspaceDeletes', false);
    await loadFromClipboard('abc');
    await typeKey();
    await run('fakeIt.backspace');
    expect(text()).toBe('ab');
  });

  it('still fixes a typo when fakeIt.backspaceDeletes is off', async () => {
    mock.setSetting('fakeIt.backspaceDeletes', false);
    mock.setSetting('fakeIt.typos', true);
    vi.spyOn(Math, 'random').mockReturnValue(0);
    await loadFromClipboard('s');
    await typeKey();
    expect(text()).toBe('q');
    await run('fakeIt.backspace');
    expect(text()).toBe('');
  });
});

describe('Restart Typing from the Beginning (fakeIt.restart)', () => {
  it('warns when there is no code yet', async () => {
    await run('fakeIt.restart');
    expect(mock.state.warnings).toEqual(['Fake It: there is no code to restart. Generate or load some first.']);
  });

  it('moves back to the start of the code, also after all of it was typed', async () => {
    await loadFromClipboard('abc');
    await typeUntil('abc');
    await run('fakeIt.restart');
    expect(statusMessages().filter(message => message === 'Start typing')).toHaveLength(2);
    await typeUntil('abcabc');
    expect(text()).toBe('abcabc');
  });
});

describe('Load Code from Clipboard (fakeIt.loadClipboard)', () => {
  it('loads the code, clears the clipboard and says "Start typing"', async () => {
    await loadFromClipboard('x = 1\n');
    expect(mock.state.clipboard).toBe('');
    expect(statusMessages()).toEqual(['Start typing']);
    expect(text()).toBe('');
    await typeUntil('x = 1\n');
    expect(text()).toBe('x = 1\n');
  });

  it('takes the code out of a Markdown code block', async () => {
    await loadFromClipboard('Sure! Here it is:\n```python\nx = 1\n```\nHave fun.');
    await typeUntil('x = 1\n');
    expect(text()).toBe('x = 1\n');
  });

  it('normalizes Windows line endings', async () => {
    await loadFromClipboard('a\r\nb');
    await typeUntil('a\nb');
    expect(text()).toBe('a\nb');
  });

  it('keeps the comments in code from the clipboard', async () => {
    await loadFromClipboard('x = 1  # one');
    await typeUntil('x = 1  # one');
    expect(text()).toBe('x = 1  # one');
  });

  it.each(['', '   \n\t'])('warns about an empty clipboard and changes nothing (%j)', async clipboard => {
    await loadFromClipboard(clipboard);
    expect(mock.state.warnings).toEqual(['Fake It: the clipboard is empty.']);
    expect(mock.state.clipboard).toBe(clipboard);
    await typeKey('a');
    expect(text()).toBe('a');
  });

  it('shows "Start typing" as a pop-up when discreet mode is off', async () => {
    mock.setSetting('fakeIt.discreetMode', false);
    await loadFromClipboard('x');
    expect(mock.state.info).toEqual(['Fake It: Start typing']);
  });
});

describe('Generate Code with Claude (fakeIt.generate)', () => {
  it('sends the prompt from the prompt tab to Claude and loads the answer', async () => {
    await generateFromPromptTab('Write the answer');
    expect(generate).toHaveBeenCalledTimes(1);
    expect(mock.state.activeEditor).toBe(editor);
    expect(statusMessages()).toContain('Start typing');
    await typeUntil('answer = 42\n');
    expect(text()).toBe('answer = 42\n');
  });

  it('tells Claude which file and language the code is for', async () => {
    await generateFromPromptTab('Task 1:\nsum two numbers');
    expect(generate.mock.calls[0][0].prompt).toBe(
      'Task 1:\nsum two numbers\n\n(The code will be inserted into src/main.py, language: python.)'
    );
  });

  it('runs Claude in the workspace folder of the file, with the configured path', async () => {
    mock.setSetting('fakeIt.claudePath', '/opt/claude');
    await generateFromPromptTab('x');
    expect(generate.mock.calls[0][0]).toMatchObject({ claudePath: '/opt/claude', cwd: '/work' });
  });

  it('picks the folder that holds the file in a multi-root workspace', async () => {
    mock.setWorkspaceFolders('/first', '/work');
    await generateFromPromptTab('x');
    expect(generate.mock.calls[0][0].cwd).toBe('/work');
  });

  it('falls back to the first workspace folder for a file outside the workspace', async () => {
    mock.setWorkspaceFolders('/first', '/second');
    await generateFromPromptTab('x');
    expect(generate.mock.calls[0][0].cwd).toBe('/first');
  });

  it('runs without a folder when none is open', async () => {
    mock.state.workspaceFolders = undefined;
    await generateFromPromptTab('x');
    expect(generate.mock.calls[0][0].cwd).toBeUndefined();
  });

  it('stops revealing code, so the prompt can be typed normally', async () => {
    await loadFromClipboard('print(1)');
    await typeKey('x', 2);
    const generation = run('fakeIt.generate');
    await flush();
    const tab = mock.state.activeEditor!;
    await typeKey('W');
    expect(tab.document.getText()).toBe('W');
    expect(text()).toBe('pr');
    await run('fakeIt.cancelPrompt');
    await generation;
  });

  it('does not call Claude when the prompt is cancelled (Esc) or empty', async () => {
    const cancelled = run('fakeIt.generate');
    await flush();
    await run('fakeIt.cancelPrompt');
    await cancelled;

    const empty = run('fakeIt.generate');
    await flush();
    await run('fakeIt.submitPrompt');
    await empty;

    expect(generate).not.toHaveBeenCalled();
    expect(statusMessages()).not.toContain('Start typing');
  });

  it('takes the code out of a Markdown code block in the answer', async () => {
    generate.mockResolvedValue('Here you go:\n```python\nx = 1\n```\n');
    await generateFromPromptTab('x');
    await typeUntil('x = 1\n');
    expect(text()).toBe('x = 1\n');
  });

  it('removes comments Claude added anyway, for the language of the file (fakeIt.removeComments)', async () => {
    generate.mockResolvedValue('# Adds numbers\ndef add(a, b):\n    """Sum."""\n    return a + b  # done\n');
    await generateFromPromptTab('x');
    await typeUntil('def add(a, b):\n    return a + b\n');
    expect(text()).toBe('def add(a, b):\n    return a + b\n');
  });

  it('keeps the comments when fakeIt.removeComments is off', async () => {
    mock.setSetting('fakeIt.removeComments', false);
    generate.mockResolvedValue('x = 1  # one\n');
    await generateFromPromptTab('x');
    await typeUntil('x = 1  # one\n');
    expect(text()).toBe('x = 1  # one\n');
  });

  it('uses the comment syntax of the file the code is for', async () => {
    editor = await mock.openEditor('', 'javascript', { fsPath: '/work/app.js' });
    generate.mockResolvedValue('let a = 1; // one\n# not a comment in JavaScript\n');
    await generateFromPromptTab('x');
    await typeUntil('let a = 1;\n# not a comment in JavaScript\n');
    expect(text()).toBe('let a = 1;\n# not a comment in JavaScript\n');
  });
});

describe('Generate Code with Claude: progress and cancelling', () => {
  it('shows only a small spinner in the status bar in discreet mode, until the code is ready', async () => {
    let finish!: (code: string) => void;
    generate.mockReturnValue(new Promise(resolve => (finish = resolve)));
    const generation = generateFromPromptTab('x');
    await vi.waitFor(() => expect(generate).toHaveBeenCalled());
    expect(spinner().visible).toBe(true);
    expect(spinner().text).toBe('$(loading~spin)');
    expect(mock.state.progress).toEqual([]);
    finish('x = 1\n');
    await generation;
    expect(spinner().visible).toBe(false);
  });

  it('cancels the generation when the spinner is clicked', async () => {
    let token: CancellationToken | undefined;
    generate.mockImplementation(options => {
      token = options.token as unknown as CancellationToken;
      return new Promise((_resolve, reject) => token!.onCancellationRequested(() => reject(new CancellationError())));
    });
    const generation = generateFromPromptTab('x');
    await vi.waitFor(() => expect(token).toBeDefined());
    await run(spinner().command!);
    await generation;
    expect(token!.isCancellationRequested).toBe(true);
    expect(mock.state.errors).toEqual([]);
    expect(spinner().visible).toBe(false);
  });

  it('shows a cancellable notification when discreet mode is off', async () => {
    mock.setSetting('fakeIt.discreetMode', false);
    await generateFromPromptTab('x');
    expect(mock.state.progress).toHaveLength(1);
    expect(mock.state.progress[0].options).toEqual({
      location: ProgressLocation.Notification,
      title: 'Fake It: Claude is writing code…',
      cancellable: true,
    });
    expect(generate.mock.calls[0][0].token).toBe(mock.state.progress[0].source.token);
    expect(spinner().visible).toBe(false);
  });

  it('shows errors as notifications', async () => {
    generate.mockRejectedValue(new Error('Not logged in'));
    await generateFromPromptTab('x');
    expect(mock.state.errors).toEqual(['Fake It: Not logged in']);
    await typeKey('a');
    expect(text()).toBe('a');
  });

  it('shows errors as notifications in discreet mode too', async () => {
    generate.mockRejectedValue('weird failure');
    await generateFromPromptTab('x');
    expect(mock.state.errors).toEqual(['Fake It: weird failure']);
  });

  it('says nothing when the generation was cancelled', async () => {
    generate.mockRejectedValue(new CancellationError());
    await generateFromPromptTab('x');
    expect(mock.state.errors).toEqual([]);
    expect(mock.state.info).toEqual([]);
  });
});

describe('Generate Code with Claude from Prompt in Clipboard (fakeIt.generateFromClipboard)', () => {
  it('sends the copied text to Claude without opening the prompt tab', async () => {
    mock.state.clipboard = '  Task 2:\nreturn 42  \n';
    await run('fakeIt.generateFromClipboard');
    expect(generate.mock.calls[0][0].prompt).toBe('Task 2:\nreturn 42\n\n(The code will be inserted into src/main.py, language: python.)');
    expect(mock.state.editors).toEqual([editor]);
    await typeUntil('answer = 42\n');
    expect(text()).toBe('answer = 42\n');
  });

  it('warns about an empty clipboard and does not call Claude', async () => {
    mock.state.clipboard = ' \n ';
    await run('fakeIt.generateFromClipboard');
    expect(mock.state.warnings).toEqual(['Fake It: the clipboard is empty.']);
    expect(generate).not.toHaveBeenCalled();
  });

  it('stops revealing the previous code while Claude is generating', async () => {
    await loadFromClipboard('abc');
    let finish!: (code: string) => void;
    generate.mockReturnValue(new Promise(resolve => (finish = resolve)));
    mock.state.clipboard = 'prompt';
    const generation = run('fakeIt.generateFromClipboard');
    await vi.waitFor(() => expect(generate).toHaveBeenCalled());
    expect(mock.context('fakeIt.active')).toBe(false);
    finish('new');
    await generation;
    await typeUntil('new');
    expect(text()).toBe('new');
  });
});

describe('settings changes', () => {
  it('hides and shows the progress counter as soon as fakeIt.showProgress changes', async () => {
    await loadFromClipboard('abcd');
    expect(progressBar().visible).toBe(true);
    mock.setSetting('fakeIt.showProgress', false);
    expect(progressBar().visible).toBe(false);
    mock.setSetting('fakeIt.showProgress', true);
    expect(progressBar().visible).toBe(true);
  });
});
