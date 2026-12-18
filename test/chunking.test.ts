import { describe, expect, it } from 'vitest';
import { nextChunkEnd, previousChunkStart } from '../src/chunking';

/* Splits `text` into the chunks revealed by consecutive key presses. */
function chunks(text: string, size: number, groupWhitespace: boolean): string[] {
  const result: string[] = [];
  for (let position = 0; position < text.length; ) {
    const end = nextChunkEnd(text, position, size, groupWhitespace);
    result.push(text.slice(position, end));
    position = end;
  }
  return result;
}

/* Splits `text` into the chunks removed by consecutive Backspace presses, from the end. */
function backspaceChunks(text: string, groupWhitespace: boolean): string[] {
  const result: string[] = [];
  for (let position = text.length; position > 0; ) {
    const start = previousChunkStart(text, position, groupWhitespace);
    result.push(text.slice(start, position));
    position = start;
  }
  return result;
}

const PYTHON = 'def f():\n        return 1\n';

describe('nextChunkEnd: one character per key press (fakeIt.charsPerKey = 1)', () => {
  it('reveals every letter and symbol with its own key press', () => {
    expect(chunks('f(x)', 1, true)).toEqual(['f', '(', 'x', ')']);
  });

  it('reveals letters and the space after them with separate key presses', () => {
    expect(chunks('t -> ()', 1, true)).toEqual(['t', ' ', '-', '>', ' ', '(', ')']);
  });
});

describe('nextChunkEnd: several characters per key press (fakeIt.charsPerKey > 1)', () => {
  it('reveals up to the requested number of characters', () => {
    expect(chunks('abcdefg', 3, false)).toEqual(['abc', 'def', 'g']);
  });

  it('does not cross whitespace when revealing several characters', () => {
    expect(nextChunkEnd('ab cd', 0, 5, true)).toBe(2);
    expect(chunks('ab cd', 5, true)).toEqual(['ab', ' ', 'cd']);
  });

  it('does not cross a line break when revealing several characters', () => {
    expect(chunks('abc\ndef', 10, true)).toEqual(['abc', '\n', 'def']);
  });

  it('crosses whitespace when grouping is off', () => {
    expect(chunks('ab cd', 5, false)).toEqual(['ab cd']);
  });

  it('treats sizes below 1 as 1', () => {
    expect(nextChunkEnd('abc', 0, 0, false)).toBe(1);
    expect(nextChunkEnd('abc', 0, -5, true)).toBe(1);
  });
});

describe('nextChunkEnd: whitespace gets its own key press (fakeIt.groupWhitespace)', () => {
  it('reveals a line break together with the following indentation', () => {
    const newline = PYTHON.indexOf('\n');
    expect(PYTHON.slice(newline, nextChunkEnd(PYTHON, newline, 1, true))).toBe('\n        ');
  });

  it('reveals a run of spaces with one key press', () => {
    expect(nextChunkEnd('x =    1', 3, 1, true)).toBe(7);
  });

  it('groups tabs as well as spaces', () => {
    expect(nextChunkEnd('a\n\t\tb', 1, 1, true)).toBe(4);
    expect(chunks('a \t b', 1, true)).toEqual(['a', ' \t ', 'b']);
  });

  it('does not merge consecutive line breaks', () => {
    expect(nextChunkEnd('a\n\n    b', 1, 1, true)).toBe(2);
    expect(chunks('a\n\n    b', 1, true)).toEqual(['a', '\n', '\n    ', 'b']);
  });

  it('keeps the indentation of a line apart from the letters that follow it', () => {
    expect(chunks(PYTHON, 1, true).slice(8, 11)).toEqual(['\n        ', 'r', 'e']);
  });

  it('splits indentation into single characters when grouping is off', () => {
    const newline = PYTHON.indexOf('\n');
    expect(PYTHON.slice(newline, nextChunkEnd(PYTHON, newline, 1, false))).toBe('\n');
    expect(chunks('a  b', 1, false)).toEqual(['a', ' ', ' ', 'b']);
  });
});

describe('nextChunkEnd: bounds', () => {
  it('never goes past the end of the text', () => {
    expect(nextChunkEnd('ab', 1, 10, false)).toBe(2);
    expect(nextChunkEnd('a   ', 1, 1, true)).toBe(4);
  });

  it('returns the text length at or past the end', () => {
    expect(nextChunkEnd('ab', 2, 1, true)).toBe(2);
    expect(nextChunkEnd('ab', 7, 1, false)).toBe(2);
    expect(nextChunkEnd('', 0, 1, true)).toBe(0);
  });

  it('always makes progress, so typing reaches the end of any text', () => {
    const text = 'if (a) {\n\t  return  "x";\n\n}\n';
    for (const size of [1, 2, 5]) {
      for (const group of [true, false]) {
        expect(chunks(text, size, group).join('')).toBe(text);
      }
    }
  });
});

describe('previousChunkStart: Backspace (fakeIt.backspaceDeletes)', () => {
  const afterIndent = PYTHON.indexOf('r');

  it('removes a single character', () => {
    expect(previousChunkStart(PYTHON, 3, true)).toBe(2);
  });

  it('removes a whole run of indentation at once', () => {
    expect(PYTHON.slice(previousChunkStart(PYTHON, afterIndent, true), afterIndent)).toBe('        ');
  });

  it('removes one space at a time when grouping is off', () => {
    expect(previousChunkStart(PYTHON, afterIndent, false)).toBe(afterIndent - 1);
  });

  it('removes a line break on its own, apart from the indentation after it', () => {
    const newline = PYTHON.indexOf('\n');
    expect(previousChunkStart(PYTHON, newline + 1, true)).toBe(newline);
    expect(backspaceChunks('a\n  b', true)).toEqual(['b', '  ', '\n', 'a']);
  });

  it('does not group a run of blanks across a line break', () => {
    expect(backspaceChunks('a  \n  b', true)).toEqual(['b', '  ', '\n', '  ', 'a']);
  });

  it('removes letters one at a time even when several were revealed at once', () => {
    expect(backspaceChunks('abc', true)).toEqual(['c', 'b', 'a']);
  });

  it('stays at the start of the text', () => {
    expect(previousChunkStart(PYTHON, 0, true)).toBe(0);
    expect(previousChunkStart(PYTHON, -3, false)).toBe(0);
  });

  it('is the inverse of nextChunkEnd for indentation', () => {
    const newline = PYTHON.indexOf('\n');
    const end = nextChunkEnd(PYTHON, newline + 1, 1, true);
    expect(previousChunkStart(PYTHON, end, true)).toBe(newline + 1);
  });

  it('can delete back to the very beginning of any text', () => {
    const text = 'if (a) {\n\t  return  "x";\n\n}\n';
    for (const group of [true, false]) {
      expect(backspaceChunks(text, group).reverse().join('')).toBe(text);
    }
  });
});
