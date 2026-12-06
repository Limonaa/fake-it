const isBlank = (char: string): boolean => char === ' ' || char === '\t';

/**
 * Returns where the next chunk of `text` ends when `size` characters are
 * revealed starting at `position`.
 *
 * With `groupWhitespace`, a run of spaces or tabs is never split across key
 * presses: the chunk is extended to the end of the run. After a line break this
 * makes the whole indentation appear at once, just like the editor's
 * auto-indent after Enter.
 */
export function nextChunkEnd(text: string, position: number, size: number, groupWhitespace: boolean): number {
  let end = Math.min(position + Math.max(1, size), text.length);
  if (groupWhitespace) {
    while (end < text.length && isBlank(text[end])) {
      end++;
    }
  }
  return end;
}

/**
 * Returns where the chunk removed by Backspace starts when `position`
 * characters of `text` have been revealed. Like a real Backspace it removes a
 * single character, except that with `groupWhitespace` a run of spaces or
 * tabs (e.g. indentation) is removed at once, mirroring `nextChunkEnd`.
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
