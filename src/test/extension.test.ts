import * as assert from 'assert';
import { nextChunkEnd, previousChunkStart } from '../chunking';
import { extractCode } from '../extractCode';
import { findPairs } from '../pairs';
import { neighborKeys, typoFor } from '../typos';

suite('findPairs', () => {
  const pairsOf = (text: string) => [...findPairs(text)].map(([open, close]) => text[open] + text[close] + open + ':' + close);

  test('pairs nested brackets', () => {
    assert.deepStrictEqual(pairsOf('f([a], {b})'), ['[]2:4', '{}7:9', '()1:10']);
  });

  test('pairs quotes on the same line and ignores brackets inside strings', () => {
    assert.deepStrictEqual(pairsOf('x = "(a"'), ['""4:7']);
  });

  test('skips escaped quotes', () => {
    assert.deepStrictEqual(pairsOf('"a\\"b"'), ['""0:5']);
  });

  test('does not pair a quote without a closing one on the same line', () => {
    assert.deepStrictEqual(pairsOf("# don't\nx = 1"), []);
  });

  test('ignores unmatched closing brackets', () => {
    assert.deepStrictEqual(pairsOf(') (]'), []);
  });
});

suite('nextChunkEnd', () => {
  const code = 'def f():\n        return 1\n';
  const newline = code.indexOf('\n');

  test('reveals the requested number of characters', () => {
    assert.strictEqual(nextChunkEnd(code, 0, 2, true), 2);
  });

  test('reveals a line break together with the following indentation', () => {
    const end = nextChunkEnd(code, newline, 1, true);
    assert.strictEqual(code.slice(newline, end), '\n        ');
  });

  test('splits indentation when grouping is off', () => {
    const end = nextChunkEnd(code, newline, 1, false);
    assert.strictEqual(code.slice(newline, end), '\n');
  });

  test('groups tabs as well as spaces', () => {
    assert.strictEqual(nextChunkEnd('a\n\t\tb', 1, 1, true), 4);
  });

  test('does not merge consecutive line breaks', () => {
    assert.strictEqual(nextChunkEnd('a\n\n    b', 1, 1, true), 2);
  });

  test('never goes past the end of the text', () => {
    assert.strictEqual(nextChunkEnd('ab', 1, 10, false), 2);
  });

  test('reveals letters and the space after them with separate key presses', () => {
    const code = 't -> ()';
    assert.strictEqual(code.slice(0, nextChunkEnd(code, 0, 1, true)), 't');
    assert.strictEqual(code.slice(1, nextChunkEnd(code, 1, 1, true)), ' ');
    assert.strictEqual(code.slice(2, nextChunkEnd(code, 2, 1, true)), '-');
  });

  test('reveals a run of spaces with one key press', () => {
    assert.strictEqual(nextChunkEnd('x =    1', 3, 1, true), 7);
  });

  test('does not cross whitespace when revealing several characters', () => {
    assert.strictEqual(nextChunkEnd('ab cd', 0, 5, true), 2);
  });
});

suite('previousChunkStart', () => {
  const code = 'def f():\n        return 1\n';
  const afterIndent = code.indexOf('r');

  test('removes a single character', () => {
    assert.strictEqual(previousChunkStart(code, 3, true), 2);
  });

  test('removes a whole run of indentation at once', () => {
    assert.strictEqual(code.slice(previousChunkStart(code, afterIndent, true), afterIndent), '        ');
  });

  test('removes one space at a time when grouping is off', () => {
    assert.strictEqual(previousChunkStart(code, afterIndent, false), afterIndent - 1);
  });

  test('removes a line break on its own', () => {
    const newline = code.indexOf('\n');
    assert.strictEqual(previousChunkStart(code, newline + 1, true), newline);
  });

  test('stays at the start of the text', () => {
    assert.strictEqual(previousChunkStart(code, 0, true), 0);
  });

  test('is the inverse of nextChunkEnd for indentation', () => {
    const newline = code.indexOf('\n');
    const end = nextChunkEnd(code, newline + 1, 1, true);
    assert.strictEqual(previousChunkStart(code, end, true), newline + 1);
  });
});

suite('extractCode', () => {
  test('returns plain text unchanged', () => {
    assert.strictEqual(extractCode('print("hi")\n'), 'print("hi")\n');
  });

  test('extracts the contents of a fenced code block', () => {
    const text = 'Here you go:\n```python\nprint("hi")\n```\nEnjoy!';
    assert.strictEqual(extractCode(text), 'print("hi")\n');
  });

  test('handles fences without a language tag', () => {
    assert.strictEqual(extractCode('```\nx = 1\n```'), 'x = 1\n');
  });

  test('normalizes Windows line endings', () => {
    assert.strictEqual(extractCode('a\r\nb\r\n'), 'a\nb\n');
  });
});

suite('typos', () => {
  test('picks neighboring keys on a QWERTY keyboard', () => {
    assert.deepStrictEqual(neighborKeys('s').sort(), ['a', 'c', 'd', 'e', 'q', 'w', 'x', 'z'].sort());
    assert.deepStrictEqual(neighborKeys('p').sort(), ['0', '9', 'l', 'o'].sort());
  });

  test('keeps the letter case', () => {
    for (let i = 0; i < 20; i++) {
      const typo = typoFor('G', () => i / 20) ?? '';
      assert.match(typo, /^[A-Z0-9]$/);
      assert.ok(neighborKeys('g').includes(typo.toLowerCase()));
    }
  });

  test('never mistypes symbols or whitespace', () => {
    for (const char of ['(', ' ', '\n', '_', '"', 'ą']) {
      assert.strictEqual(typoFor(char), undefined);
    }
  });
});
