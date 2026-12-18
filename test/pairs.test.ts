import { describe, expect, it } from 'vitest';
import { findPairs } from '../src/pairs';

/* Lists the pairs as "<open><close><openIndex>:<closeIndex>", in the order they were found. */
const pairsOf = (text: string) => [...findPairs(text)].map(([open, close]) => `${text[open]}${text[close]}${open}:${close}`);

describe('findPairs (fakeIt.autoClosePairs)', () => {
  it('pairs round, square and curly brackets', () => {
    expect(pairsOf('()[]{}')).toEqual(['()0:1', '[]2:3', '{}4:5']);
  });

  it('pairs nested brackets', () => {
    expect(pairsOf('f([a], {b})')).toEqual(['[]2:4', '{}7:9', '()1:10']);
  });

  it('pairs brackets across lines', () => {
    expect(pairsOf('{\n  x\n}')).toEqual(['{}0:6']);
  });

  it('pairs double, single and backtick quotes on the same line', () => {
    expect(pairsOf(`"a" 'b' \`c\``)).toEqual(['""0:2', "''4:6", '``8:10']);
  });

  it('ignores brackets inside strings', () => {
    expect(pairsOf('x = "(a"')).toEqual(['""4:7']);
    expect(pairsOf("f('[', x)")).toEqual(["''2:4", '()1:8']);
  });

  it('skips escaped quotes', () => {
    expect(pairsOf('"a\\"b"')).toEqual(['""0:5']);
  });

  it('treats an escaped backslash as a backslash, not as an escape for the quote', () => {
    expect(pairsOf('"a\\\\" + "b"')).toEqual(['""0:4', '""8:10']);
  });

  it('does not pair a quote without a closing one on the same line', () => {
    expect(pairsOf("# don't\nx = 1")).toEqual([]);
    expect(pairsOf('"a\nb"')).toEqual([]);
  });

  it('pairs template literals across lines', () => {
    expect(pairsOf('`a\nb`')).toEqual(['``0:4']);
  });

  it('does not pair different kinds of quotes with each other', () => {
    expect(pairsOf(`"it's"`)).toEqual(['""0:5']);
  });

  it('ignores unmatched closing brackets', () => {
    expect(pairsOf(') (]')).toEqual([]);
  });

  it('leaves an unclosed opening bracket unpaired', () => {
    expect(pairsOf('f(a')).toEqual([]);
    expect(pairsOf('((a)')).toEqual(['()1:3']);
  });

  it('does not pair mismatched brackets', () => {
    expect(pairsOf('(]')).toEqual([]);
  });

  it('returns nothing for text without brackets or quotes', () => {
    expect(findPairs('let x = 1;').size).toBe(0);
    expect(findPairs('').size).toBe(0);
  });
});
