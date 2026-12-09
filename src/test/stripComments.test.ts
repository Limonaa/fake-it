import * as assert from 'assert';
import { stripComments } from '../stripComments';

suite('stripComments', () => {
  test('removes Python comments and docstrings but keeps strings', () => {
    const code = [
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
      '',
    ].join('\n');
    assert.strictEqual(stripComments(code, 'python'), [
      'def total(items):',
      '    result = 0',
      "    label = '#1'",
      '    for x in items:',
      '        result += x',
      '    return result',
      '',
    ].join('\n'));
  });

  test('keeps a docstring that is the only statement of a function', () => {
    const code = 'def todo():\n    """Not implemented."""\n';
    assert.strictEqual(stripComments(code, 'python'), code);
  });

  test('keeps triple-quoted strings that are values', () => {
    const code = 'text = """\nhello\n"""\nprint(text)\n';
    assert.strictEqual(stripComments(code, 'python'), code);
  });

  test('keeps the spacing between functions', () => {
    const code = 'def a():\n    pass\n\n\ndef b():\n    pass\n';
    assert.strictEqual(stripComments(code, 'python'), code);
  });

  test('collapses the empty lines left around a removed comment', () => {
    const code = 'x = 1\n\n# section\n\ny = 2\n';
    assert.strictEqual(stripComments(code, 'python'), 'x = 1\n\ny = 2\n');
  });

  test('removes C-style line and block comments', () => {
    const code = [
      '/**',
      ' * Adds numbers.',
      ' */',
      'int add(int a, int b) { // inline',
      '  return a + b; /* sum */',
      '}',
      'const char *url = "http://x.y/*z*/";',
      '',
    ].join('\n');
    assert.strictEqual(stripComments(code, 'c'), [
      'int add(int a, int b) {',
      '  return a + b;',
      '}',
      'const char *url = "http://x.y/*z*/";',
      '',
    ].join('\n'));
  });

  test('keeps C preprocessor lines', () => {
    const code = '#include <stdio.h>\nint main() { return 0; }\n';
    assert.strictEqual(stripComments(code, 'c'), code);
  });

  test('removes nested OCaml comments and keeps type variables', () => {
    const code = "(* outer (* inner *) still *)\nlet id : 'a -> 'a = fun x -> x (* identity *)\n";
    assert.strictEqual(stripComments(code, 'ocaml'), "let id : 'a -> 'a = fun x -> x\n");
  });

  test('only treats # at the start of a word as a shell comment', () => {
    const code = '#!/bin/sh\necho $# ${#x} # count\n';
    assert.strictEqual(stripComments(code, 'shellscript'), '#!/bin/sh\necho $# ${#x}\n');
  });

  test('keeps template literals in JavaScript', () => {
    const code = 'const u = `http://a//b`; // link\n';
    assert.strictEqual(stripComments(code, 'javascript'), 'const u = `http://a//b`;\n');
  });

  test('leaves unknown languages unchanged', () => {
    const code = '# not sure what this is\n';
    assert.strictEqual(stripComments(code, 'plaintext'), code);
  });
});
