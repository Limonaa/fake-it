const FENCED_BLOCK = /```[^\n]*\r?\n([\s\S]*?)```/;

/**
 * Returns the contents of the first Markdown code block, or the whole text
 * when there is none. Line endings are normalized to `\n`.
 */
export function extractCode(text: string): string {
  const match = FENCED_BLOCK.exec(text);
  const code = match ? match[1] : text;
  return code.replace(/\r\n/g, '\n');
}
