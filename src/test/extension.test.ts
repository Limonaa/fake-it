import * as assert from 'assert';
import { extractCode } from '../extractCode';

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
