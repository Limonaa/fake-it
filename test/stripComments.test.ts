import { describe, expect, it } from 'vitest';
import { stripComments } from '../src/stripComments';

const lines = (...text: string[]) => text.join('\n');

describe('stripComments: Python', () => {
  it('removes comments and docstrings but keeps strings', () => {
    const code = lines(
      '"""Module docstring."""',
      '',
      '# Read the input',
      'def total(items):',
      '    """Return the sum."""',
      '    result = 0  # running sum',
      "    label = '#1'",
      '    for x in items:',
      '        result += x',
      '    return result',
      ''
    );
    expect(stripComments(code, 'python')).toBe(
      lines('def total(items):', '    result = 0', "    label = '#1'", '    for x in items:', '        result += x', '    return result', '')
    );
  });

  it('removes multi-line docstrings of functions and classes', () => {
    const code = lines(
      'class Stack:',
      "    '''",
      '    A stack.',
      "    '''",
      '    def push(self, x):',
      '        """',
      '        Push x.',
      '        """',
      '        self.items.append(x)',
      ''
    );
    expect(stripComments(code, 'python')).toBe(lines('class Stack:', '    def push(self, x):', '        self.items.append(x)', ''));
  });

  it('keeps a docstring that is the only statement of a function', () => {
    const code = 'def todo():\n    """Not implemented."""\n';
    expect(stripComments(code, 'python')).toBe(code);
  });

  it('keeps triple-quoted strings that are values', () => {
    const code = 'text = """\nhello\n"""\nprint(text)\n';
    expect(stripComments(code, 'python')).toBe(code);
  });

  it('keeps a string statement in the middle of a function', () => {
    const code = 'def f():\n    x = 1\n    """not a docstring"""\n    return x\n';
    expect(stripComments(code, 'python')).toBe(code);
  });

  it('keeps # inside strings and f-strings', () => {
    const code = 'print(f"{n:#x}", "#", \'# no\')  # yes\n';
    expect(stripComments(code, 'python')).toBe('print(f"{n:#x}", "#", \'# no\')\n');
  });

  it('keeps the shebang line', () => {
    expect(stripComments('#!/usr/bin/env python3\nprint(1)  # one\n', 'python')).toBe('#!/usr/bin/env python3\nprint(1)\n');
  });

  it('keeps the spacing between functions', () => {
    const code = 'def a():\n    pass\n\n\ndef b():\n    pass\n';
    expect(stripComments(code, 'python')).toBe(code);
  });

  it('collapses the empty lines left around a removed comment', () => {
    expect(stripComments('x = 1\n\n# section\n\ny = 2\n', 'python')).toBe('x = 1\n\ny = 2\n');
  });

  it('removes a trailing comment at the end of the file without a final line break', () => {
    expect(stripComments('x = 1  # done', 'python')).toBe('x = 1');
  });

  it('returns an empty file for code that is only comments', () => {
    expect(stripComments('# a\n# b\n', 'python').trim()).toBe('');
  });
});

describe('stripComments: C-like languages', () => {
  it('removes C line and block comments but keeps strings', () => {
    const code = lines(
      '/**',
      ' * Adds numbers.',
      ' */',
      'int add(int a, int b) { // inline',
      '  return a + b; /* sum */',
      '}',
      'const char *url = "http://x.y/*z*/";',
      ''
    );
    expect(stripComments(code, 'c')).toBe(lines('int add(int a, int b) {', '  return a + b;', '}', 'const char *url = "http://x.y/*z*/";', ''));
  });

  it('keeps C and C++ preprocessor lines', () => {
    const code = '#include <stdio.h>\n#define N 10\nint main() { return 0; }\n';
    expect(stripComments(code, 'c')).toBe(code);
    expect(stripComments(code, 'cpp')).toBe(code);
  });

  it('keeps character literals that hold a quote', () => {
    expect(stripComments("char q = '\"'; // quote\n", 'c')).toBe("char q = '\"';\n");
  });

  it('removes a block comment in the middle of a line', () => {
    expect(stripComments('int x = /* five */ 5;\n', 'cpp')).toBe('int x =  5;\n');
  });

  it('keeps template literals and URLs in JavaScript', () => {
    expect(stripComments('const u = `http://a//b`; // link\n', 'javascript')).toBe('const u = `http://a//b`;\n');
    expect(stripComments('const u = "https://example.com"; // home\n', 'javascript')).toBe('const u = "https://example.com";\n');
  });

  it('keeps escaped quotes inside strings', () => {
    expect(stripComments("const s = 'it\\'s // fine'; // gone\n", 'typescript')).toBe("const s = 'it\\'s // fine';\n");
  });

  it('removes JSDoc from TypeScript and JSX files', () => {
    const code = '/** Says hi. */\nexport function hi(): string {\n  return "hi"; // greeting\n}\n';
    const expected = 'export function hi(): string {\n  return "hi";\n}\n';
    for (const language of ['typescript', 'typescriptreact', 'javascript', 'javascriptreact']) {
      expect(stripComments(code, language)).toBe(expected);
    }
  });

  it('removes C# XML doc comments and keeps interpolated strings', () => {
    const code = '/// <summary>Adds.</summary>\nvar s = $"{a} // {b}"; // done\n';
    expect(stripComments(code, 'csharp')).toBe('var s = $"{a} // {b}";\n');
  });

  it('keeps Go raw strings', () => {
    expect(stripComments('x := `a // b` // c\n', 'go')).toBe('x := `a // b`\n');
  });

  it('removes Rust comments and keeps lifetimes', () => {
    const code = "/// Returns s.\nfn id<'a>(s: &'a str) -> &'a str { s } // identity\n";
    expect(stripComments(code, 'rust')).toBe("fn id<'a>(s: &'a str) -> &'a str { s }\n");
  });

  it.each(['java', 'kotlin', 'swift', 'dart', 'scala', 'php', 'objective-c', 'go', 'csharp'])(
    'removes // and /* */ comments in %s',
    language => {
      const code = 'val x = 1 // one\n/* two\n   three */\nval y = "//"\n';
      expect(stripComments(code, language)).toBe('val x = 1\nval y = "//"\n');
    }
  );
});

describe('stripComments: ML-family languages', () => {
  it('removes nested OCaml comments and keeps type variables', () => {
    const code = "(* outer (* inner *) still *)\nlet id : 'a -> 'a = fun x -> x (* identity *)\n";
    expect(stripComments(code, 'ocaml')).toBe("let id : 'a -> 'a = fun x -> x\n");
  });

  it('keeps OCaml strings that look like comments', () => {
    expect(stripComments('let s = "(* no *)" (* yes *)\n', 'ocaml')).toBe('let s = "(* no *)"\n');
  });

  it('removes F# line and block comments', () => {
    expect(stripComments('let x = 1 // one\n(* two (* three *) *)\nlet y = 2\n', 'fsharp')).toBe('let x = 1\nlet y = 2\n');
  });

  it('removes nested Haskell and Elm comments', () => {
    const code = '{- outer {- inner -} still -}\nmain = print 1 -- one\n';
    expect(stripComments(code, 'haskell')).toBe('main = print 1\n');
    expect(stripComments(code, 'elm')).toBe('main = print 1\n');
  });

  it('keeps Haskell strings that look like comments', () => {
    expect(stripComments('s = "-- no" -- yes\n', 'haskell')).toBe('s = "-- no"\n');
  });
});

describe('stripComments: other languages', () => {
  it('removes Lua line and block comments', () => {
    const code = '--[[\nblock\n]]\nlocal x = 1 -- one\nprint("--")\n';
    expect(stripComments(code, 'lua')).toBe('local x = 1\nprint("--")\n');
  });

  it('removes SQL comments and keeps strings', () => {
    const code = "SELECT 1; -- one\n/* two */\nSELECT '--', 'it''s';\n";
    expect(stripComments(code, 'sql')).toBe("SELECT 1;\nSELECT '--', 'it''s';\n");
  });

  it('only treats # at the start of a word as a shell comment', () => {
    expect(stripComments('#!/bin/sh\necho $# ${#x} # count\n', 'shellscript')).toBe('#!/bin/sh\necho $# ${#x}\n');
  });

  it('keeps # inside shell strings', () => {
    expect(stripComments('echo "# not" \'# not\' # yes\n', 'shellscript')).toBe('echo "# not" \'# not\'\n');
  });

  it('keeps Ruby string interpolation', () => {
    expect(stripComments('puts "#{name}" # greet\n', 'ruby')).toBe('puts "#{name}"\n');
  });

  it.each(['ruby', 'perl', 'r', 'julia', 'elixir'])('removes # comments in %s and keeps "#" strings', language => {
    expect(stripComments('# heading\nx = "#" # one\n', language)).toBe('x = "#"\n');
  });

  it('removes PowerShell line and block comments', () => {
    const code = '<#\n.SYNOPSIS\n#>\n$x = "#" # one\nWrite-Output $x\n';
    expect(stripComments(code, 'powershell')).toBe('$x = "#"\nWrite-Output $x\n');
  });
});

describe('stripComments: general behavior', () => {
  it('leaves unknown languages unchanged', () => {
    const code = '# not sure what this is\n// or this\n';
    expect(stripComments(code, 'plaintext')).toBe(code);
    expect(stripComments(code, 'markdown')).toBe(code);
  });

  it('leaves code without comments unchanged', () => {
    const code = 'function f(a, b) {\n\n  return a / b * 2;\n}\n';
    expect(stripComments(code, 'javascript')).toBe(code);
  });

  it('handles empty code', () => {
    expect(stripComments('', 'python')).toBe('');
  });

  it('removes an unterminated block comment up to the end of the file', () => {
    expect(stripComments('a();\n/* never closed\nb();\n', 'javascript')).toBe('a();\n');
  });

  it('keeps the indentation of code before a trailing comment', () => {
    expect(stripComments('if (a) {\n    go(); // now\n}\n', 'javascript')).toBe('if (a) {\n    go();\n}\n');
  });
});

/*
 * Code that Claude can plausibly generate, where removing comments must not
 * change or delete actual code.
 */
describe('stripComments: real-world code that must survive', () => {
  it('keeps Haskell LANGUAGE pragmas', () => {
    const code = '{-# LANGUAGE ScopedTypeVariables #-}\nmodule Main where\n\nmain = pure () -- run\n';
    expect(stripComments(code, 'haskell')).toBe('{-# LANGUAGE ScopedTypeVariables #-}\nmodule Main where\n\nmain = pure ()\n');
  });

  it('keeps the last index of a Perl array ($#array)', () => {
    const code = 'for my $i (0 .. $#items) { print $i; } # loop\n';
    expect(stripComments(code, 'perl')).toBe('for my $i (0 .. $#items) { print $i; }\n');
  });

  it('removes PHP # comments and keeps PHP 8 attributes', () => {
    const code = '<?php\n#[Pure]\nfunction f() { return 1; } # one\n';
    expect(stripComments(code, 'php')).toBe('<?php\n#[Pure]\nfunction f() { return 1; }\n');
  });

  it('keeps JavaScript regular expressions that contain /*', () => {
    const code = "const trim = s => s.replace(/\\/*$/, '');\nexport default trim;\n";
    expect(stripComments(code, 'javascript')).toBe(code);
  });

  it('still removes comments after a division', () => {
    const code = 'const half = total / 2; // half\nconst ratio = a / b /* ratio */;\n';
    expect(stripComments(code, 'typescript')).toBe('const half = total / 2;\nconst ratio = a / b ;\n');
  });

  it('keeps regular expressions with slashes in a character class and flags', () => {
    const code = "const parts = path.split(/[/\\\\]+/g); // split\nif (x) return /\\/\\//.test(url);\n";
    expect(stripComments(code, 'javascript')).toBe("const parts = path.split(/[/\\\\]+/g);\nif (x) return /\\/\\//.test(url);\n");
  });

  it('removes nested block comments in Swift and Kotlin', () => {
    for (const language of ['swift', 'kotlin']) {
      expect(stripComments('/* a /* b */ c */\nlet x = 1\n', language)).toBe('let x = 1\n');
    }
  });

  it('removes nested Rust block comments completely', () => {
    const code = '/* outer /* inner */ still outer */\nfn main() {}\n';
    expect(stripComments(code, 'rust')).toBe('fn main() {}\n');
  });
});
