const CLOSING_BRACKET = new Map([
  ['(', ')'],
  ['[', ']'],
  ['{', '}'],
]);
const QUOTES = new Set(['"', "'", '`']);

/**
 * Finds bracket and quote pairs in `text`, mapping the index of each opening
 * character to the index of its closing one. Used to imitate the editor's
 * auto-closing: when the opening character is typed, the closing one appears
 * right away.
 *
 * Quotes are only paired when the closing quote is on the same line (template
 * literals may span lines). Brackets inside strings are ignored. Unmatched
 * characters are simply not paired, so they are typed as usual.
 */
export function findPairs(text: string): Map<number, number> {
  const pairs = new Map<number, number>();
  const openBrackets: number[] = [];

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (QUOTES.has(char)) {
      const close = findClosingQuote(text, i);
      if (close !== -1) {
        pairs.set(i, close);
        i = close;
      }
      continue;
    }

    if (CLOSING_BRACKET.has(char)) {
      openBrackets.push(i);
      continue;
    }

    const open = openBrackets[openBrackets.length - 1];
    if (open !== undefined && CLOSING_BRACKET.get(text[open]) === char) {
      openBrackets.pop();
      pairs.set(open, i);
    }
  }
  return pairs;
}

function findClosingQuote(text: string, open: number): number {
  const quote = text[open];
  for (let i = open + 1; i < text.length; i++) {
    const char = text[i];
    if (char === '\\') {
      i++;
    } else if (char === quote) {
      return i;
    } else if (char === '\n' && quote !== '`') {
      return -1;
    }
  }
  return -1;
}
