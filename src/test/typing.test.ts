import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';

/** Loads `code` into the extension through the clipboard command. */
async function load(code: string): Promise<void> {
  await vscode.env.clipboard.writeText(code);
  await vscode.commands.executeCommand('fakeIt.loadClipboard');
}

async function openEditor(language: string): Promise<vscode.TextEditor> {
  const document = await vscode.workspace.openTextDocument({ language, content: '' });
  return vscode.window.showTextDocument(document);
}

/** Presses a key `times` times; every key press goes through the `type` command. */
async function press(times: number): Promise<void> {
  for (let i = 0; i < times; i++) {
    await vscode.commands.executeCommand('type', { text: 'x' });
  }
}

/** Presses keys until the document holds `code` (or clearly never will). */
async function typeUntil(editor: vscode.TextEditor, code: string, pressesPerChar = 2): Promise<void> {
  for (let i = 0; i < code.length * pressesPerChar && editor.document.getText() !== code; i++) {
    await press(1);
  }
}

async function backspace(times: number): Promise<void> {
  for (let i = 0; i < times; i++) {
    await vscode.commands.executeCommand('fakeIt.backspace');
  }
}

const PYTHON = [
  'def greet(name):',
  '    message = "Hello, " + name + "!"',
  "    items = [1, 2, {'a': (3, 4)}]",
  '    if name:',
  '        print(f"{message} {len(items)}")',
  '    return message',
  '',
].join('\n');

const OCAML = [
  'let rec map f = function',
  '  | [] -> []',
  '  | x :: t -> f x :: map f t',
  '',
  "let pair : 'a -> 'a * 'a = fun x -> (x, x)",
  '',
].join('\n');

suite('Typing in a real editor', () => {
  teardown(async () => {
    await vscode.commands.executeCommand('fakeIt.stop');
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
  });

  for (const [language, code] of [['python', PYTHON], ['ocaml', OCAML], ['typescript', 'const f = (a: string[]) => `${a[0]}`;\n']]) {
    test(`types ${language} code exactly`, async () => {
      const editor = await openEditor(language);
      await load(code);
      await typeUntil(editor, code);
      assert.strictEqual(editor.document.getText(), code);
    });

    test(`survives backspacing through ${language} code`, async () => {
      const editor = await openEditor(language);
      await load(code);
      // Move forward and back repeatedly, stopping before the code is complete.
      for (let round = 0; round < code.length / 8; round++) {
        for (let i = 0; i < 9 && editor.document.getText().length < code.length - 15; i++) {
          await press(1);
        }
        await backspace(4);
      }
      await typeUntil(editor, code);
      assert.strictEqual(editor.document.getText(), code);
    });
  }

  test('auto-closes brackets and quotes like the editor', async () => {
    const editor = await openEditor('python');
    await load('print("hi")\n');
    await press(6); // p r i n t (
    assert.strictEqual(editor.document.getText(), 'print()');
    assert.strictEqual(editor.selection.active.character, 6, 'cursor between the brackets');
    await press(1); // "
    assert.strictEqual(editor.document.getText(), 'print("")');
    await press(3); // h i "
    assert.strictEqual(editor.document.getText(), 'print("hi")');
    assert.strictEqual(editor.selection.active.character, 10, 'closing quote typed over');
    await backspace(1); // removes the closing quote
    await backspace(3); // i h "  -> the opening quote takes its closing one along
    assert.strictEqual(editor.document.getText(), 'print()');
    await typeUntil(editor, 'print("hi")\n');
    assert.strictEqual(editor.document.getText(), 'print("hi")\n');
  });

  test('generates code from a multi-line prompt', async () => {
    const promptFile = path.join(os.tmpdir(), `fake-it-prompt-${process.pid}.txt`);
    process.env.FAKE_CLAUDE_PROMPT_FILE = promptFile;
    const fakeClaude = path.resolve(__dirname, '../../src/test/fixtures/fake-claude');
    await vscode.workspace.getConfiguration('fakeIt').update('claudePath', fakeClaude, vscode.ConfigurationTarget.Global);
    try {
      const target = await openEditor('python');
      const generation = vscode.commands.executeCommand('fakeIt.generate');

      // Wait for the prompt tab, write a long multi-line prompt and submit it.
      for (let i = 0; i < 50 && vscode.window.activeTextEditor?.document === target.document; i++) {
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      const promptTab = vscode.window.activeTextEditor!;
      assert.notStrictEqual(promptTab.document, target.document, 'prompt tab opened');
      const prompt = 'Task 1:\n' + 'Write a function that '.repeat(40) + '\nreturns 42.';
      await promptTab.edit(builder => builder.insert(new vscode.Position(0, 0), prompt));
      await vscode.commands.executeCommand('fakeIt.submitPrompt');
      await generation;

      assert.strictEqual(vscode.window.activeTextEditor?.document, target.document, 'back in the target editor');
      assert.ok(fs.readFileSync(promptFile, 'utf8').startsWith(prompt), 'the whole prompt reached Claude');
      await typeUntil(target, 'answer = "42"\n');
      assert.strictEqual(target.document.getText(), 'answer = "42"\n');
    } finally {
      await vscode.workspace.getConfiguration('fakeIt').update('claudePath', undefined, vscode.ConfigurationTarget.Global);
      fs.rmSync(promptFile, { force: true });
    }
  });

  test('generates code from a prompt in the clipboard', async () => {
    const promptFile = path.join(os.tmpdir(), `fake-it-prompt-${process.pid}.txt`);
    process.env.FAKE_CLAUDE_PROMPT_FILE = promptFile;
    const fakeClaude = path.resolve(__dirname, '../../src/test/fixtures/fake-claude');
    await vscode.workspace.getConfiguration('fakeIt').update('claudePath', fakeClaude, vscode.ConfigurationTarget.Global);
    try {
      const target = await openEditor('python');
      const prompt = 'Task 2:\nreturn 42 from the clipboard';
      await vscode.env.clipboard.writeText(prompt);
      await vscode.commands.executeCommand('fakeIt.generateFromClipboard');

      assert.ok(fs.readFileSync(promptFile, 'utf8').startsWith(prompt), 'the clipboard prompt reached Claude');
      await typeUntil(target, 'answer = "42"\n');
      assert.strictEqual(target.document.getText(), 'answer = "42"\n');
    } finally {
      await vscode.workspace.getConfiguration('fakeIt').update('claudePath', undefined, vscode.ConfigurationTarget.Global);
      fs.rmSync(promptFile, { force: true });
    }
  });

  test('makes typos and fixes them on the next key presses', async () => {
    const settings = vscode.workspace.getConfiguration('fakeIt');
    await settings.update('typos', true, vscode.ConfigurationTarget.Global);
    await settings.update('typoChance', 100, vscode.ConfigurationTarget.Global);
    try {
      const code = PYTHON;
      const editor = await openEditor('python');
      await load(code);
      let typos = 0;
      for (let i = 0; i < code.length * 4 && editor.document.getText() !== code; i++) {
        await press(1);
        if (!code.startsWith(editor.document.getText())) {
          typos++;
        }
      }
      assert.ok(typos > 10, `expected typos, saw ${typos}`);
      assert.strictEqual(editor.document.getText(), code);

      // Backspace also fixes a typo.
      await vscode.commands.executeCommand('workbench.action.closeAllEditors');
      const second = await openEditor('python');
      await load('abc');
      await press(1);
      assert.notStrictEqual(second.document.getText(), 'a');
      await backspace(1);
      assert.strictEqual(second.document.getText(), '');
      await typeUntil(second, 'abc', 4);
      assert.strictEqual(second.document.getText(), 'abc');
    } finally {
      await settings.update('typos', undefined, vscode.ConfigurationTarget.Global);
      await settings.update('typoChance', undefined, vscode.ConfigurationTarget.Global);
    }
  });

  test('starts over after the whole file is cleared', async () => {
    const code = PYTHON;
    const editor = await openEditor('python');
    await load(code);
    await press(30);

    // Select all + Backspace.
    await vscode.commands.executeCommand('editor.action.selectAll');
    await backspace(1);
    assert.strictEqual(editor.document.getText(), '');
    await typeUntil(editor, code);
    assert.strictEqual(editor.document.getText(), code);

    // Select all + any key replaces the selection with the start of the code.
    await vscode.commands.executeCommand('fakeIt.restart');
    await vscode.commands.executeCommand('editor.action.selectAll');
    await press(1);
    assert.strictEqual(editor.document.getText(), code[0]);
    await typeUntil(editor, code);
    assert.strictEqual(editor.document.getText(), code);
  });

  test('restart shortcut moves back to the beginning of the code', async () => {
    const editor = await openEditor('python');
    await load('abc');
    await typeUntil(editor, 'abc');
    await vscode.commands.executeCommand('fakeIt.restart');
    await typeUntil(editor, 'abcabc');
    assert.strictEqual(editor.document.getText(), 'abcabc');
  });

  test('dead keys and press-and-hold accents do not bypass the buffer', async () => {
    const code = PYTHON;
    const editor = await openEditor('python');
    await load(code);
    await press(20);
    // A dead key (e.g. " on US-International) or the macOS accent menu sends composition commands instead of `type`.
    await vscode.commands.executeCommand('compositionStart');
    await vscode.commands.executeCommand('compositionType', { text: '"', replacePrevCharCnt: 0, replaceNextCharCnt: 0, positionDelta: 0 });
    await vscode.commands.executeCommand('replacePreviousChar', { text: 'ë', replaceCharCnt: 1 });
    await vscode.commands.executeCommand('compositionEnd');
    assert.ok(code.startsWith(editor.document.getText()), `document diverged from the code: ${JSON.stringify(editor.document.getText())}`);
    await typeUntil(editor, code);
    assert.strictEqual(editor.document.getText(), code);
  });
});
