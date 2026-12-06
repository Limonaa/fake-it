import * as assert from 'assert';
import { nextChunkEnd, previousChunkStart } from '../chunking';
import { extractCode } from '../extractCode';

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
    assert.strictEqual(nextChunkEnd('ab  ', 1, 10, true), 4);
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
