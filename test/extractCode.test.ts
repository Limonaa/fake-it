import { describe, expect, it } from 'vitest';
import { extractCode } from '../src/extractCode';

describe('extractCode', () => {
  it('returns plain text unchanged', () => {
    expect(extractCode('print("hi")\n')).toBe('print("hi")\n');
  });

  it('extracts the contents of a fenced code block and drops the prose around it', () => {
    const text = 'Here you go:\n```python\nprint("hi")\n```\nEnjoy!';
    expect(extractCode(text)).toBe('print("hi")\n');
  });

  it('handles fences without a language tag', () => {
    expect(extractCode('```\nx = 1\n```')).toBe('x = 1\n');
  });

  it('handles fences with extra words after the language tag', () => {
    expect(extractCode('```ts title="a.ts"\nlet a = 1;\n```')).toBe('let a = 1;\n');
  });

  it('takes only the first code block when there are several', () => {
    expect(extractCode('```\nfirst\n```\ntext\n```\nsecond\n```')).toBe('first\n');
  });

  it('keeps indentation and blank lines inside the block', () => {
    const code = 'def f():\n\n    return 1\n';
    expect(extractCode('```python\n' + code + '```')).toBe(code);
  });

  it('normalizes Windows line endings', () => {
    expect(extractCode('a\r\nb\r\n')).toBe('a\nb\n');
  });

  it('normalizes Windows line endings inside a fenced block', () => {
    expect(extractCode('Intro\r\n```js\r\nlet a;\r\nlet b;\r\n```\r\n')).toBe('let a;\nlet b;\n');
  });

  it('returns the whole text when a fence is never closed', () => {
    expect(extractCode('```python\nx = 1\n')).toBe('```python\nx = 1\n');
  });

  it('returns an empty string for an empty block', () => {
    expect(extractCode('```\n```')).toBe('');
  });
});
