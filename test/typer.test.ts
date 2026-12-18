import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GhostTyper } from '../src/typer';
import { EndOfLine, mock, Position, Range, Selection, type MockTextEditor } from './mocks/vscode';

let typer: GhostTyper;
let editor: MockTextEditor;

beforeEach(async () => {
  mock.reset();
  editor = await mock.openEditor('', 'python');
  typer = new GhostTyper();
});

afterEach(() => typer.dispose());

const text = () => editor.document.getText();
const statusBar = () => mock.state.statusBarItems[0];
const messages = () => mock.state.statusBarMessages.map(message => message.text);

async function press(times = 1): Promise<void> {
  for (let i = 0; i < times; i++) {
    await typer.typeNext();
  }
}

async function backspace(times = 1): Promise<void> {
  for (let i = 0; i < times; i++) {
    await typer.deletePrevious();
  }
}

/* Presses keys until the document holds `expected` (or clearly never will). */
async function typeUntil(expected: string, pressesPerChar = 4): Promise<void> {
  for (let i = 0; i < expected.length * pressesPerChar && text() !== expected; i++) {
    await press();
  }
}

/* Records the document after each of `times` key presses. */
async function steps(times: number): Promise<string[]> {
  const result: string[] = [];
  for (let i = 0; i < times; i++) {
    await press();
    result.push(text());
  }
  return result;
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

const TYPESCRIPT = 'const f = (a: string[]) => `${a[0]}`;\nif (f([""])) {\n\treturn { ok: \'yes\' };\n}\n';

const JAVA = [
  'public class Main {',
  '    public static void main(String[] args) {',
  '        String s = "it\'s \\"quoted\\" (really)";',
  "        char c = '\\'';",
  '        System.out.println(s + c);',
  '    }',
  '}',
  '',
].join('\n');

const SAMPLES: Array<[string, string]> = [
  ['python', PYTHON],
  ['ocaml', OCAML],
  ['typescript', TYPESCRIPT],
  ['java', JAVA],
];

describe('GhostTyper: loading code', () => {
  it('keeps the code hidden until keys are pressed', () => {
    typer.load('print(1)\n');
    expect(text()).toBe('');
    expect(typer.hasCode).toBe(true);
  });

  it('starts handling key presses and sets fakeIt.active for the Enter/Tab/Backspace/Esc shortcuts', () => {
    expect(typer.isTyping).toBe(false);
    typer.load('x');
    expect(typer.isTyping).toBe(true);
    expect(mock.context('fakeIt.active')).toBe(true);
  });

  it('does nothing for empty code', async () => {
    typer.load('');
    expect(typer.isTyping).toBe(false);
    expect(typer.hasCode).toBe(false);
    expect(mock.context('fakeIt.active')).toBe(false);
    await press();
    expect(text()).toBe('');
  });

  it('ignores key presses before any code is loaded', async () => {
    await press(3);
    await backspace();
    expect(text()).toBe('');
  });

  it('replaces previously loaded code and starts from its beginning', async () => {
    typer.load('first');
    await press(2);
    typer.load('second');
    await press(2);
    expect(text()).toBe('fise');
  });

  it('ignores key presses when no editor is open', async () => {
    typer.load('abc');
    mock.closeEditor(editor);
    await expect(press()).resolves.toBeUndefined();
    await expect(backspace()).resolves.toBeUndefined();
  });
});

describe('GhostTyper: revealing code one key press at a time', () => {
  it('reveals one character per key press by default', async () => {
    typer.load('abc');
    expect(await steps(3)).toEqual(['a', 'ab', 'abc']);
  });

  it('inserts the code at the cursor, keeping the rest of the file', async () => {
    editor = await mock.openEditor('# header\n\n# footer\n', 'python');
    editor.setCursor('# header\n'.length);
    typer.load('x = 1\n');
    await typeUntil('# header\nx = 1\n\n# footer\n');
    expect(text()).toBe('# header\nx = 1\n\n# footer\n');
  });

  it('keeps the cursor after the revealed code and scrolls it into view', async () => {
    typer.load('abc');
    await press(2);
    expect(editor.cursorOffset).toBe(2);
    expect(editor.revealedRanges.length).toBeGreaterThanOrEqual(2);
  });

  it.each(SAMPLES)('types %s code exactly', async (_language, code) => {
    typer.load(code);
    await typeUntil(code);
    expect(text()).toBe(code);
  });

  it('stops after the last character: "Everything done", fakeIt.active off, progress hidden', async () => {
    typer.load('ab');
    await press(2);
    expect(text()).toBe('ab');
    expect(typer.isTyping).toBe(false);
    expect(mock.context('fakeIt.active')).toBe(false);
    expect(messages()).toContain('Everything done');
    expect(statusBar().visible).toBe(false);
  });

  it('lets the keyboard work normally after everything was typed', async () => {
    typer.load('ab');
    await press(2);
    await press(3);
    expect(text()).toBe('ab');
  });

  it('reveals several characters per key press with fakeIt.charsPerKey', async () => {
    mock.setSetting('fakeIt.charsPerKey', 3);
    typer.load('abcdefg');
    expect(await steps(3)).toEqual(['abc', 'abcdef', 'abcdefg']);
  });

  it('reveals a run of spaces and a line break with its indentation in one key press (fakeIt.groupWhitespace)', async () => {
    typer.load('if x:\n    y =   1');
    await press(5);
    expect(await steps(3)).toEqual(['if x:\n    ', 'if x:\n    y', 'if x:\n    y ']);
    expect(await steps(2)).toEqual(['if x:\n    y =', 'if x:\n    y =   ']);
  });

  it('reveals whitespace one character at a time with fakeIt.groupWhitespace off', async () => {
    mock.setSetting('fakeIt.groupWhitespace', false);
    typer.load(':\n  y');
    expect(await steps(4)).toEqual([':', ':\n', ':\n ', ':\n  ']);
  });

  it('applies changed settings on the next key press', async () => {
    typer.load('abcdefgh');
    await press();
    mock.setSetting('fakeIt.charsPerKey', 4);
    await press();
    expect(text()).toBe('abcde');
  });

  it('never interleaves fast key presses', async () => {
    typer.load(PYTHON);
    const presses = Array.from({ length: 40 }, (_unused, i) => (i % 7 === 6 ? typer.deletePrevious() : typer.typeNext()));
    await Promise.all(presses);
    expect(PYTHON.startsWith(text().replace(/[)\]}"']+$/, ''))).toBe(true);
    await typeUntil(PYTHON);
    expect(text()).toBe(PYTHON);
  });

  it('does not create an undo stop for every revealed character', async () => {
    typer.load('ab(c)d');
    await typeUntil('ab(c)');
    await backspace(2);
    expect(editor.editOptions.length).toBeGreaterThan(0);
    for (const options of editor.editOptions) {
      expect(options).toEqual({ undoStopBefore: false, undoStopAfter: false });
    }
  });
});

describe('GhostTyper: line endings', () => {
  it.each(SAMPLES)('types %s code into a CRLF (Windows) file', async (_language, code) => {
    editor = await mock.openEditor('', 'plaintext', { eol: EndOfLine.CRLF });
    typer.load(code);
    const expected = code.replace(/\n/g, '\r\n');
    await typeUntil(expected);
    expect(text()).toBe(expected);
  });

  it('deletes line breaks of a CRLF file with Backspace like real code, not like a normal Backspace', async () => {
    editor = await mock.openEditor('', 'plaintext', { eol: EndOfLine.CRLF });
    typer.load('a\nb\n  c;');
    await typeUntil('a\r\nb\r\n  c');
    await backspace(3);
    expect(text()).toBe('a\r\nb');
    await backspace(2);
    expect(text()).toBe('a');
    expect(mock.executedIds()).not.toContain('deleteLeft');
    await typeUntil('a\r\nb\r\n  c');
    expect(text()).toBe('a\r\nb\r\n  c');
  });
});

describe('GhostTyper: auto-closing brackets and quotes (fakeIt.autoClosePairs)', () => {
  it('shows the closing bracket or quote right away, with the cursor in between, and types over it', async () => {
    typer.load('print("hi")\n');
    await press(6);
    expect(text()).toBe('print()');
    expect(editor.cursorOffset).toBe(6);
    await press();
    expect(text()).toBe('print("")');
    expect(editor.cursorOffset).toBe(7);
    await press(2);
    expect(text()).toBe('print("hi")');
    await press();
    expect(text()).toBe('print("hi")');
    expect(editor.cursorOffset).toBe(10);
    await press();
    expect(text()).toBe('print("hi")');
    expect(editor.cursorOffset).toBe(11);
    await press();
    expect(text()).toBe('print("hi")\n');
  });

  it('handles nested pairs', async () => {
    typer.load('f([{}])');
    expect(await steps(7)).toEqual(['f', 'f()', 'f([])', 'f([{}])', 'f([{}])', 'f([{}])', 'f([{}])']);
    expect(editor.cursorOffset).toBe(7);
  });

  it('keeps the closing bracket after the cursor across lines', async () => {
    typer.load('{\n  x\n}');
    await press(3);
    expect(text()).toBe('{\n  x}');
    await typeUntil('{\n  x\n}');
    expect(text()).toBe('{\n  x\n}');
  });

  it('auto-closes with several characters per key press too', async () => {
    mock.setSetting('fakeIt.charsPerKey', 10);
    typer.load('foo(bar) + 1');
    await press();
    expect(text()).toBe('foo(bar)');
    expect(editor.cursorOffset).toBe(8);
  });

  it('types closing characters one by one when turned off', async () => {
    mock.setSetting('fakeIt.autoClosePairs', false);
    typer.load('print("hi")');
    expect(await steps(7)).toEqual(['p', 'pr', 'pri', 'prin', 'print', 'print(', 'print("']);
  });

  it('uses the setting that was on when the code was loaded', async () => {
    typer.load('(a)');
    mock.setSetting('fakeIt.autoClosePairs', false);
    await press();
    expect(text()).toBe('()');
  });

  it('types the closing character normally if it was deleted from after the cursor', async () => {
    typer.load('(a)');
    await press();
    await editor.edit(builder => builder.delete(new Range(new Position(0, 1), new Position(0, 2))));
    expect(text()).toBe('(');
    await typeUntil('(a)');
    expect(text()).toBe('(a)');
  });
});

describe('GhostTyper: Backspace (fakeIt.backspaceDeletes)', () => {
  it('deletes the last revealed character and steps back in the code, then types it again', async () => {
    typer.load('abcd');
    await press(3);
    await backspace();
    expect(text()).toBe('ab');
    await press();
    expect(text()).toBe('abc');
    await press();
    expect(text()).toBe('abcd');
  });

  it('removes a whole run of indentation at once', async () => {
    typer.load('if x:\n        y = 1');
    await typeUntil('if x:\n        y');
    await backspace();
    expect(text()).toBe('if x:\n        ');
    await backspace();
    expect(text()).toBe('if x:\n');
    await backspace();
    expect(text()).toBe('if x:');
  });

  it('removes one space at a time with fakeIt.groupWhitespace off', async () => {
    mock.setSetting('fakeIt.groupWhitespace', false);
    typer.load('a   b');
    await press(4);
    await backspace();
    expect(text()).toBe('a  ');
  });

  it('removes the auto-inserted closing bracket together with the opening one', async () => {
    typer.load('print("hi")\n');
    await press(10);
    expect(text()).toBe('print("hi")');
    await backspace(); // the closing quote
    expect(text()).toBe('print("hi)');
    await backspace(3); // i h "  -> the opening quote has no auto-inserted closing one left
    expect(text()).toBe('print()');
    await backspace(); // ( takes its ) along
    expect(text()).toBe('print');
    await typeUntil('print("hi")\n');
    expect(text()).toBe('print("hi")\n');
  });

  it('removes the closing quote shown ahead when the opening one is deleted', async () => {
    typer.load('x = "abc"');
    await press(5);
    expect(text()).toBe('x = ""');
    await backspace();
    expect(text()).toBe('x = ');
  });

  it('leaves Backspace alone once everything was typed (the key works normally again)', async () => {
    typer.load('ab');
    await press(2);
    await backspace();
    expect(text()).toBe('ab');
  });

  it('updates the progress counter', async () => {
    typer.load('abcd');
    await press(2);
    expect(statusBar().text).toBe('$(keyboard) 50%');
    await backspace();
    expect(statusBar().text).toBe('$(keyboard) 25%');
  });

  it('behaves like a normal Backspace when the cursor was moved away from the revealed code', async () => {
    editor = await mock.openEditor('keep', 'python');
    typer.load('abc');
    await press(2);
    expect(text()).toBe('keepab');
    editor.setCursor(2);
    await backspace();
    expect(mock.executedIds()).toContain('deleteLeft');
    expect(text()).toBe('kepab');
  });

  it('behaves like a normal Backspace when nothing was revealed yet', async () => {
    editor = await mock.openEditor('old text', 'python');
    typer.load('abc');
    await backspace();
    expect(mock.executedIds()).toContain('deleteLeft');
    expect(text()).toBe('old tex');
  });

  it('behaves like a normal Backspace on a selection', async () => {
    editor = await mock.openEditor('one two ', 'python');
    typer.load('abc');
    await press(2);
    editor.setCursor(7, 4); // "two"
    await backspace();
    expect(text()).toBe('one  ab');
  });

  it('does nothing while typing is stopped (Backspace is then not bound to it)', async () => {
    typer.load('abc');
    await press(2);
    typer.stop();
    await backspace();
    expect(text()).toBe('ab');
    expect(mock.executedIds()).not.toContain('deleteLeft');
  });
});

describe('GhostTyper: typos (fakeIt.typos)', () => {
  beforeEach(() => {
    mock.setSetting('fakeIt.typos', true);
    mock.setSetting('fakeIt.typoChance', 50);
  });

  it('never makes typos when turned off (the default)', async () => {
    mock.setSetting('fakeIt.typos', undefined);
    vi.spyOn(Math, 'random').mockReturnValue(0);
    typer.load('abcdef');
    expect(await steps(6)).toEqual(['a', 'ab', 'abc', 'abcd', 'abcde', 'abcdef']);
  });

  it('types a neighboring key, deletes it on the next key press and types the right one on the press after that', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0); // always make a typo, always pick the first neighbor
    typer.load('sa');
    expect(await steps(3)).toEqual(['q', '', 's']);
    expect(await steps(3)).toEqual(['sq', 's', 'sa']);
    expect(typer.isTyping).toBe(false);
  });

  it('keeps the letter case of the mistyped letter', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    typer.load('S');
    await press();
    expect(text()).toBe('Q');
  });

  it('mistypes digits too', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    typer.load('5');
    await press();
    expect(text()).toBe('4');
  });

  it('never mistypes symbols, brackets, quotes or whitespace', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    typer.load('( "_ .');
    expect(await steps(5)).toEqual(['(', '( ', '( "', '( "_', '( "_ ']);
  });

  it('makes typos only as often as fakeIt.typoChance says', async () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.6); // above the 50% chance
    typer.load('abc');
    expect(await steps(1)).toEqual(['a']);
    mock.setSetting('fakeIt.typoChance', 70);
    random.mockReturnValueOnce(0.6).mockReturnValueOnce(0);
    expect(await steps(1)).toEqual(['af']);
  });

  it('uses 3% as the default chance', async () => {
    mock.setSetting('fakeIt.typoChance', undefined);
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.031);
    typer.load('ab');
    await press();
    expect(text()).toBe('a');
    random.mockReturnValue(0.029);
    await press();
    expect(text()).not.toBe('ab');
  });

  it('fixes the typo with Backspace instead of deleting the character before it', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    typer.load('xs');
    await press(3);
    expect(text()).toBe('x');
    await press();
    expect(text()).toBe('xq');
    await backspace();
    expect(text()).toBe('x');
    await press();
    expect(text()).toBe('xs');
  });

  it('makes a typo inside auto-closed brackets without breaking them', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    typer.load('f(s)');
    await typeUntil('f(s)', 8);
    expect(text()).toBe('f(s)');
  });

  it('forgets a pending typo when the whole file is typed over', async () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    typer.load('s');
    await press();
    expect(text()).toBe('q');
    editor.setCursor(1, 0);
    random.mockReturnValue(0.99);
    await press();
    expect(text()).toBe('s');
  });

  it.each(SAMPLES)('still ends with exactly the right %s code', async (_language, code) => {
    let seed = 7;
    vi.spyOn(Math, 'random').mockImplementation(() => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646);
    mock.setSetting('fakeIt.typoChance', 30);
    typer.load(code);
    let typos = 0;
    for (let i = 0; i < code.length * 6 && text() !== code; i++) {
      await press();
      if (!code.startsWith(text().replace(/[)\]}"'`]+$/, ''))) {
        typos++;
      }
    }
    expect(typos).toBeGreaterThan(5);
    expect(text()).toBe(code);
  });
});

describe('GhostTyper: typing over a selection', () => {
  it('replaces a selection like a normal key press', async () => {
    editor = await mock.openEditor('x = OLD', 'python');
    typer.load('new');
    editor.setCursor(7, 4);
    await press();
    expect(text()).toBe('x = n');
    await press(2);
    expect(text()).toBe('x = new');
  });

  it('starts over from the beginning of the code when the whole file is selected and replaced', async () => {
    typer.load(PYTHON);
    await press(30);
    editor.setCursor(text().length, 0);
    await press();
    expect(text()).toBe(PYTHON[0]);
    await typeUntil(PYTHON);
    expect(text()).toBe(PYTHON);
  });
});

describe('GhostTyper: clearing the file starts the code over', () => {
  async function clearFile(target = editor): Promise<void> {
    const all = new Range(new Position(0, 0), target.document.positionAt(target.document.getText().length));
    await target.edit(builder => builder.delete(all));
  }

  it('starts from the beginning after select all + delete', async () => {
    typer.load(PYTHON);
    await press(30);
    await clearFile();
    expect(text()).toBe('');
    await typeUntil(PYTHON);
    expect(text()).toBe(PYTHON);
  });

  it('starts typing again after everything was typed', async () => {
    typer.load('abc');
    await press(3);
    expect(typer.isTyping).toBe(false);
    await clearFile();
    expect(typer.isTyping).toBe(true);
    expect(mock.context('fakeIt.active')).toBe(true);
    await press(3);
    expect(text()).toBe('abc');
  });

  it('ignores files other than the one being typed in', async () => {
    const other = editor;
    await other.edit(builder => builder.insert(new Position(0, 0), 'zzz'));
    editor = await mock.openEditor('', 'python');
    typer.load('abcd');
    await press(2);
    await clearFile(other);
    await press();
    expect(text()).toBe('abc');
  });

  it('stays stopped when the file is cleared before anything was typed', async () => {
    editor = await mock.openEditor('old', 'python');
    typer.load('abc');
    typer.stop();
    await clearFile();
    expect(typer.isTyping).toBe(false);
  });
});

describe('GhostTyper: restart (Ctrl+Alt+R)', () => {
  it('moves back to the beginning of the code, also after all of it was typed', async () => {
    typer.load('abc');
    await typeUntil('abc');
    typer.restart();
    expect(typer.hasCode).toBe(true);
    await typeUntil('abcabc');
    expect(text()).toBe('abcabc');
  });

  it('moves back in the middle of the code and reactivates typing', async () => {
    typer.load('abcdef');
    await press(3);
    typer.stop();
    typer.restart();
    await press(2);
    expect(text()).toBe('abcab');
    expect(typer.isTyping).toBe(true);
  });
});

describe('GhostTyper: pause, resume and stop (Ctrl+Alt+T, Esc)', () => {
  it('stops handling key presses on stop (Esc)', async () => {
    typer.load('abc');
    await press();
    typer.stop();
    expect(typer.isTyping).toBe(false);
    expect(mock.context('fakeIt.active')).toBe(false);
    await press();
    expect(text()).toBe('a');
  });

  it('pauses and resumes with toggle', async () => {
    typer.load('abc');
    await press();
    typer.toggle();
    expect(typer.isTyping).toBe(false);
    await press();
    expect(text()).toBe('a');
    typer.toggle();
    expect(typer.isTyping).toBe(true);
    await press();
    expect(text()).toBe('ab');
  });

  it('resumes after stop with toggle', async () => {
    typer.load('abc');
    typer.stop();
    typer.toggle();
    await press();
    expect(text()).toBe('a');
  });

  it('cannot be resumed once everything was typed', async () => {
    typer.load('a');
    await press();
    typer.toggle();
    expect(typer.isTyping).toBe(false);
    expect(mock.context('fakeIt.active')).toBe(false);
  });
});

describe('GhostTyper: progress in the status bar (fakeIt.showProgress)', () => {
  it('shows a keyboard icon and the percentage, without the extension name', async () => {
    typer.load('abcd');
    expect(statusBar().visible).toBe(true);
    expect(statusBar().text).toBe('$(keyboard) 0%');
    await press();
    expect(statusBar().text).toBe('$(keyboard) 25%');
    expect(statusBar().text).not.toMatch(/fake/i);
  });

  it('rounds the percentage down', async () => {
    typer.load('abc');
    await press(2);
    expect(statusBar().text).toBe('$(keyboard) 66%');
  });

  it('pauses or resumes when clicked', () => {
    typer.load('abc');
    expect(statusBar().command).toBe('fakeIt.toggle');
    expect(statusBar().tooltip).toMatch(/pause or resume/i);
  });

  it('shows a pause icon while paused', () => {
    typer.load('abcd');
    typer.toggle();
    expect(statusBar().text).toBe('$(debug-pause) 0%');
    expect(statusBar().visible).toBe(true);
  });

  it('is hidden before code is loaded and after everything was typed', async () => {
    expect(statusBar().visible).toBe(false);
    typer.load('a');
    await press();
    expect(statusBar().visible).toBe(false);
  });

  it('is hidden when fakeIt.showProgress is off, and shown again when it is turned back on', async () => {
    mock.setSetting('fakeIt.showProgress', false);
    typer.load('abcd');
    await press();
    expect(statusBar().visible).toBe(false);
    mock.setSetting('fakeIt.showProgress', true);
    typer.refreshStatusBar();
    expect(statusBar().visible).toBe(true);
    expect(statusBar().text).toBe('$(keyboard) 25%');
  });

  it('is removed when the extension shuts down', () => {
    typer.dispose();
    expect(statusBar().disposed).toBe(true);
    expect(mock.listenerCounts.changeTextDocument).toBe(0);
  });
});

describe('GhostTyper: failed edits', () => {
  it('does not skip code when an edit is rejected', async () => {
    typer.load('abc');
    mock.state.failEdits = true;
    await press();
    mock.state.failEdits = false;
    await press();
    expect(text()).toBe('a');
  });

  it('keeps working after an edit throws', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    typer.load('abc');
    vi.spyOn(editor, 'edit').mockRejectedValueOnce(new Error('editor closed'));
    await press();
    expect(error).toHaveBeenCalledWith('[fake-it] Failed to edit text:', expect.any(Error));
    await press();
    expect(text()).toBe('a');
  });
});

/*
 * Random key presses and Backspaces across code samples and settings. After
 * every step the text before the cursor must be the start of the code, and
 * the text after it only closing brackets and quotes shown ahead of time.
 */
describe('GhostTyper: random key presses and Backspaces', () => {
  function random(seed: number): () => number {
    return () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
  }

  const settings = [
    { charsPerKey: 1, groupWhitespace: true, autoClosePairs: true, eol: EndOfLine.LF },
    { charsPerKey: 1, groupWhitespace: false, autoClosePairs: true, eol: EndOfLine.CRLF },
    { charsPerKey: 3, groupWhitespace: true, autoClosePairs: true, eol: EndOfLine.CRLF },
    { charsPerKey: 2, groupWhitespace: false, autoClosePairs: false, eol: EndOfLine.LF },
  ];

  const cases = SAMPLES.flatMap(([language, code]) => settings.map(setting => ({ language, code, ...setting })));

  it.each(cases)(
    '$language with charsPerKey=$charsPerKey, groupWhitespace=$groupWhitespace, autoClosePairs=$autoClosePairs, eol=$eol',
    async ({ code, charsPerKey, groupWhitespace, autoClosePairs, eol }) => {
      mock.setSetting('fakeIt.charsPerKey', charsPerKey);
      mock.setSetting('fakeIt.groupWhitespace', groupWhitespace);
      mock.setSetting('fakeIt.autoClosePairs', autoClosePairs);
      editor = await mock.openEditor('', 'plaintext', { eol });
      typer.load(code);
      const next = random(code.length * 31 + charsPerKey);

      for (let step = 0; step < code.length * 3 && typer.isTyping; step++) {
        if (next() < 0.35) {
          await typer.deletePrevious();
        } else {
          await typer.typeNext();
        }
        const document = text().replace(/\r\n/g, '\n');
        const cursor = editor.document.getText(new Range(new Position(0, 0), editor.selection.active)).replace(/\r\n/g, '\n').length;
        const before = document.slice(0, cursor);
        const after = document.slice(cursor);
        expect(code.startsWith(before), `step ${step}: ${JSON.stringify(document)}`).toBe(true);
        expect(after, `step ${step}: ${JSON.stringify(document)}`).toMatch(/^[)\]}"'`]*$/);
      }

      await typeUntil(code.replace(/\n/g, eol === EndOfLine.CRLF ? '\r\n' : '\n'));
      expect(text().replace(/\r\n/g, '\n')).toBe(code);
    }
  );
});

describe('GhostTyper: works with Selection objects from VS Code', () => {
  it('treats a reversed selection like any other selection', async () => {
    editor = await mock.openEditor('abcdef', 'python');
    editor.selection = new Selection(new Position(0, 4), new Position(0, 1));
    typer.load('X');
    await press();
    expect(text()).toBe('aXef');
  });
});
