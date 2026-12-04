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
