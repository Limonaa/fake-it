const isBlank = (char: string): boolean => char === ' ' || char === '\t';

/**
 * Returns where the next chunk of `text` ends when it is revealed starting at
 * `position`.
 *
 * With `groupWhitespace`, letters and symbols are revealed on their own (up to
 * `size` at a time), while whitespace gets a key press of its own:
 * - a run of spaces or tabs is revealed at once,
 * - a line break comes together with the indentation of the next line, like
 *   the editor's auto-indent after Enter.
 *
 * Without it, exactly `size` characters are revealed.
 */
export function nextChunkEnd(text: string, position: number, size: number, groupWhitespace: boolean): number {
  if (position >= text.length) {
    return text.length;
  }
  const limit = Math.max(1, size);
  if (!groupWhitespace) {
    return Math.min(position + limit, text.length);
  }

  let end = position + 1;
  if (text[position] === '\n' || isBlank(text[position])) {
    while (end < text.length && isBlank(text[end])) {
      end++;
    }
    return end;
  }
  while (end < text.length && end - position < limit && text[end] !== '\n' && !isBlank(text[end])) {
    end++;
  }
  return end;
}

/**
 * Returns where the chunk removed by Backspace starts when `position`
 * characters of `text` have been revealed. Like a real Backspace it removes a
 * single character, except that with `groupWhitespace` a run of spaces or
 * tabs (e.g. indentation) is removed at once.
 */
export function previousChunkStart(text: string, position: number, groupWhitespace: boolean): number {
  if (position <= 0) {
    return 0;
  }
  let start = position - 1;
  if (groupWhitespace && isBlank(text[start])) {
    while (start > 0 && isBlank(text[start - 1])) {
      start--;
    }
  }
  return start;
}
