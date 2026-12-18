interface Syntax {
  line: string[];
  block: Array<[open: string, close: string]>;
  quotes: string[];
  /* Block comments can contain other block comments, e.g. (* (* *) *) in OCaml. */
  nestedBlocks?: boolean;
  /* A line comment only starts at the beginning of a word, e.g. `#` in shell (`$#` is not a comment). */
  lineAtWordStart?: boolean;
  /* A line comment never starts right after this character, e.g. `$#array` in Perl. */
  lineNotAfter?: string;
  /* Python: triple-quoted strings, and docstrings count as comments. */
  python?: boolean;
  /* JavaScript/TypeScript: regular expression literals such as /\/*$/ are not comments. */
  regex?: boolean;
  /* Text that looks like a block comment but is code, e.g. Haskell pragmas {-# ... #-}. */
  keep?: Array<[open: string, close: string]>;
  /* A line comment token followed by this character is code, e.g. PHP 8 attributes #[...]. */
  lineNotBefore?: string;
}

const C_LIKE: Syntax = { line: ['//'], block: [['/*', '*/']], quotes: ['"', "'", '`'] };
const C_LIKE_NESTED: Syntax = { ...C_LIKE, nestedBlocks: true };
const JS: Syntax = { ...C_LIKE, regex: true };
const HASH: Syntax = { line: ['#'], block: [], quotes: ['"', "'"] };

const SYNTAX: Record<string, Syntax> = {
  python: { ...HASH, python: true },
  javascript: JS,
  javascriptreact: JS,
  typescript: JS,
  typescriptreact: JS,
  java: C_LIKE,
  c: C_LIKE,
  cpp: C_LIKE,
  csharp: C_LIKE,
  go: C_LIKE,
  // These languages allow block comments inside block comments.
  kotlin: C_LIKE_NESTED,
  swift: C_LIKE_NESTED,
  dart: C_LIKE_NESTED,
  scala: C_LIKE_NESTED,
  php: { ...C_LIKE, line: ['//', '#'], lineNotBefore: '[' },
  'objective-c': C_LIKE,
  // A single quote also starts lifetimes ('a) or type variables, so only double quotes are strings.
  rust: { line: ['//'], block: [['/*', '*/']], quotes: ['"'], nestedBlocks: true },
  ocaml: { line: [], block: [['(*', '*)']], quotes: ['"'], nestedBlocks: true },
  fsharp: { line: ['//'], block: [['(*', '*)']], quotes: ['"'], nestedBlocks: true },
  haskell: { line: ['--'], block: [['{-', '-}']], quotes: ['"'], nestedBlocks: true, keep: [['{-#', '#-}']] },
  elm: { line: ['--'], block: [['{-', '-}']], quotes: ['"'], nestedBlocks: true },
  lua: { line: ['--'], block: [['--[[', ']]']], quotes: ['"', "'"] },
  sql: { line: ['--'], block: [['/*', '*/']], quotes: ["'", '"'] },
  shellscript: { ...HASH, lineAtWordStart: true },
  ruby: HASH,
  perl: { ...HASH, lineNotAfter: '$' },
  r: HASH,
  julia: HASH,
  elixir: HASH,
  powershell: { line: ['#'], block: [['<#', '#>']], quotes: ['"', "'"] },
};

/**
 * Removes comments from `code` written in the VS Code language `languageId`.
 * Lines that held only a comment are dropped; code before a trailing comment
 * is kept. Strings are respected, so `"#1"` or `"// not a comment"` stay.
 * Unknown languages are returned unchanged.
 */
export function stripComments(code: string, languageId: string): string {
  const syntax = SYNTAX[languageId];
  if (!syntax) {
    return code;
  }
  const comment = new Array<boolean>(code.length).fill(false);
  const docstringCandidates: Array<[start: number, end: number]> = [];

  for (let i = 0; i < code.length; ) {
    if (i === 0 && code.startsWith('#!')) {
      i = lineEnd(code, i); // shebang
      continue;
    }

    const kept = syntax.keep?.find(([open]) => code.startsWith(open, i));
    if (kept) {
      const close = code.indexOf(kept[1], i + kept[0].length);
      i = close === -1 ? code.length : close + kept[1].length;
      continue;
    }

    const block = syntax.block.find(([open]) => code.startsWith(open, i));
    if (block) {
      const end = blockEnd(code, i, block, syntax.nestedBlocks ?? false);
      comment.fill(true, i, end);
      i = end;
      continue;
    }

    const line = syntax.line.find(token => code.startsWith(token, i));
    if (
      line &&
      (!syntax.lineAtWordStart || i === 0 || /\s/.test(code[i - 1])) &&
      (!syntax.lineNotAfter || i === 0 || code[i - 1] !== syntax.lineNotAfter) &&
      (!syntax.lineNotBefore || code[i + line.length] !== syntax.lineNotBefore)
    ) {
      const end = lineEnd(code, i);
      comment.fill(true, i, end);
      i = end;
      continue;
    }

    const triple = syntax.python ? ['"""', "'''"].find(token => code.startsWith(token, i)) : undefined;
    if (triple) {
      const close = code.indexOf(triple, i + 3);
      const end = close === -1 ? code.length : close + 3;
      docstringCandidates.push([i, end]);
      i = end;
      continue;
    }

    if (syntax.quotes.includes(code[i])) {
      i = stringEnd(code, i);
      continue;
    }

    if (syntax.regex && code[i] === '/' && startsRegex(code, i)) {
      i = regexEnd(code, i);
      continue;
    }
    i++;
  }

  for (const [start, end] of docstringCandidates) {
    if (isDocstring(code, start, end)) {
      comment.fill(true, start, end);
    }
  }
  return removeMarked(code, comment);
}

function lineEnd(code: string, from: number): number {
  const end = code.indexOf('\n', from);
  return end === -1 ? code.length : end;
}

function blockEnd(code: string, start: number, [open, close]: [string, string], nested: boolean): number {
  let depth = 0;
  for (let i = start; i < code.length; ) {
    if (nested && code.startsWith(open, i)) {
      depth++;
      i += open.length;
    } else if (code.startsWith(close, i)) {
      i += close.length;
      if (!nested || --depth === 0) {
        return i;
      }
    } else {
      i++;
    }
  }
  return code.length;
}

/* Keywords after which a `/` starts a regular expression rather than a division. */
const REGEX_KEYWORDS = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await']);

/**
 * Tells a regular expression literal from a division: a `/` starts a regex
 * when the code before it cannot end an expression (an operator, an opening
 * bracket, a comma, the start of the code or one of a few keywords).
 */
function startsRegex(code: string, slash: number): boolean {
  let i = slash - 1;
  while (i >= 0 && /\s/.test(code[i])) {
    i--;
  }
  if (i < 0) {
    return true;
  }
  const previous = code[i];
  if (/[\w$]/.test(previous)) {
    let start = i;
    while (start > 0 && /[\w$]/.test(code[start - 1])) {
      start--;
    }
    return REGEX_KEYWORDS.has(code.slice(start, i + 1));
  }
  return !/[)\]}"'`]/.test(previous);
}

/* Returns the index after a regular expression literal and its flags. */
function regexEnd(code: string, start: number): number {
  let inClass = false;
  for (let i = start + 1; i < code.length; i++) {
    const char = code[i];
    if (char === '\\') {
      i++;
    } else if (char === '\n') {
      return start + 1; // not a regex after all; continue right after the slash
    } else if (char === '[') {
      inClass = true;
    } else if (char === ']') {
      inClass = false;
    } else if (char === '/' && !inClass) {
      i++;
      while (i < code.length && /[a-z]/i.test(code[i])) {
        i++;
      }
      return i;
    }
  }
  return start + 1;
}

function stringEnd(code: string, start: number): number {
  const quote = code[start];
  for (let i = start + 1; i < code.length; i++) {
    if (code[i] === '\\') {
      i++;
    } else if (code[i] === quote) {
      return i + 1;
    } else if (code[i] === '\n' && quote !== '`') {
      return i;
    }
  }
  return code.length;
}

/**
 * A Python docstring is a triple-quoted string that is a statement of its own,
 * placed at the start of the module or right after a line ending with `:`
 * (def, class). It is only removed if more code follows in the same block, so
 * a body never ends up empty.
 */
function isDocstring(code: string, start: number, end: number): boolean {
  const lineStart = code.lastIndexOf('\n', start - 1) + 1;
  const indent = code.slice(lineStart, start);
  if (indent.trim() !== '' || code.slice(end, lineEnd(code, end)).trim() !== '') {
    return false;
  }

  const before = code.slice(0, lineStart).replace(/#[^\n]*/g, '').trimEnd();
  if (before !== '' && !before.endsWith(':')) {
    return false;
  }

  const nextLine = code.slice(lineEnd(code, end) + 1).split('\n').find(line => line.trim() !== '');
  return nextLine !== undefined && nextLine.length - nextLine.trimStart().length >= indent.length;
}

/**
 * Builds the code without the marked characters. Lines left empty by a removed
 * comment are dropped, and so is an empty line that would end up right after
 * another one because of that, so the original spacing is otherwise kept.
 */
function removeMarked(code: string, comment: boolean[]): string {
  const lines: string[] = [];
  let droppedSinceLastLine = false;
  let lineStart = 0;

  for (const line of code.split('\n')) {
    const lineEndIndex = lineStart + line.length;
    let kept = '';
    let hadComment = false;
    for (let i = lineStart; i < lineEndIndex; i++) {
      if (comment[i]) {
        hadComment = true;
      } else {
        kept += code[i];
      }
    }
    lineStart = lineEndIndex + 1;

    const result = hadComment ? kept.trimEnd() : line;
    if (hadComment && result.trim() === '') {
      droppedSinceLastLine = true;
      continue;
    }
    const previousIsBlank = lines.length === 0 || lines[lines.length - 1].trim() === '';
    if (result.trim() === '' && previousIsBlank && droppedSinceLastLine) {
      continue;
    }
    lines.push(result);
    droppedSinceLastLine = false;
  }
  return lines.join('\n');
}
