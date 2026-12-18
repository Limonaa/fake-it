import { EventEmitter, once } from 'events';
import { PassThrough, Writable } from 'stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const spawn = vi.hoisted(() => vi.fn());
vi.mock('child_process', () => ({ spawn }));

/* Stands in for the Claude Code process. */
class FakeProcess extends EventEmitter {
  readonly pid = 4321;
  readonly stdout = new PassThrough();
  readonly stderr = new PassThrough();
  stdinText = '';
  stdinEnded = false;
  readonly stdin = new Writable({
    write: (chunk, _encoding, callback) => {
      this.stdinText += chunk.toString();
      callback();
    },
    final: callback => {
      this.stdinEnded = true;
      callback();
    },
  });
  readonly kill = vi.fn(() => this.emit('close', null));

  /* Writes the output and exits with `code`, like the real process would. */
  async exit({ stdout = '', stderr = '', code = 0 }: { stdout?: string; stderr?: string; code?: number | null } = {}): Promise<void> {
    const ended = Promise.all([once(this.stdout, 'end'), once(this.stderr, 'end')]);
    this.stdout.end(stdout);
    this.stderr.end(stderr);
    await ended;
    this.emit('close', code);
  }
}

let processes: FakeProcess[] = [];
const originalPlatform = Object.getOwnPropertyDescriptor(process, 'platform')!;

beforeEach(() => {
  processes = [];
  spawn.mockReset();
  spawn.mockImplementation(() => {
    const child = new FakeProcess();
    processes.push(child);
    return child;
  });
});

afterEach(() => {
  Object.defineProperty(process, 'platform', originalPlatform);
});

/* Loads src/claude.ts as it runs on `platform` (it checks the platform once, when loaded). */
async function loadOn(platform: NodeJS.Platform) {
  Object.defineProperty(process, 'platform', { ...originalPlatform, value: platform });
  vi.resetModules();
  const vscode = await import('./mocks/vscode');
  const { generateCode } = await import('../src/claude');
  const source = new vscode.CancellationTokenSource();
  const generate = (options: { prompt?: string; claudePath?: string; cwd?: string } = {}) =>
    generateCode({
      prompt: options.prompt ?? 'Write hello world',
      claudePath: options.claudePath ?? 'claude',
      cwd: options.cwd,
      token: source.token as never,
    });
  return { vscode, source, generate };
}

/* Waits until the `index`-th process (counting from 0) has been started. */
async function started(index = 0): Promise<FakeProcess> {
  await vi.waitFor(() => {
    if (!processes[index]) {
      throw new Error(`process ${index} not started`);
    }
  });
  return processes[index];
}

const ISOLATION_FLAGS = ['--safe-mode', '--no-session-persistence'];

describe('generateCode: running Claude Code', () => {
  it('runs `claude -p` with read-only tools and a code-only system prompt', async () => {
    const { generate } = await loadOn('linux');
    const result = generate({ cwd: '/work/project' });
    const child = await started();
    await child.exit({ stdout: 'print("hi")\n' });
    await result;

    const [command, args, options] = spawn.mock.calls[0];
    expect(command).toBe('claude');
    expect(args.slice(0, 8)).toEqual(['-p', '--output-format', 'text', '--tools', 'Read', 'Glob', 'Grep', '--append-system-prompt']);
    expect(args.slice(9)).toEqual(ISOLATION_FLAGS);
    expect(options.cwd).toBe('/work/project');
    expect(options.shell).toBeUndefined();
  });

  it('tells Claude to answer with bare code only', async () => {
    const { generate } = await loadOn('linux');
    void generate();
    const systemPrompt: string = spawn.mock.calls[0][1][8];
    expect(systemPrompt).toMatch(/only the source code/i);
    expect(systemPrompt).toMatch(/no comments/i);
    expect(systemPrompt).toMatch(/no docstrings/i);
    expect(systemPrompt).toMatch(/no example usage, no tests/i);
    expect(systemPrompt).toMatch(/do not use markdown code fences/i);
    expect(systemPrompt).toMatch(/do not create or modify any files/i);
  });

  it('keeps the system prompt on one line and free of double quotes, so cmd.exe can pass it on', async () => {
    const { generate } = await loadOn('linux');
    void generate();
    const systemPrompt: string = spawn.mock.calls[0][1][8];
    expect(systemPrompt).not.toMatch(/["\r\n]/);
  });

  it('never gives Claude tools that can change files or run commands', async () => {
    const { generate } = await loadOn('linux');
    void generate();
    const args: string[] = spawn.mock.calls[0][1];
    const tools = args.slice(args.indexOf('--tools') + 1, args.indexOf('--append-system-prompt'));
    expect(tools).toEqual(['Read', 'Glob', 'Grep']);
    const flags = args.filter((_arg, index) => args[index - 1] !== '--append-system-prompt');
    expect(flags.join(' ')).not.toMatch(/Bash|Write|Edit|permission|dangerously/);
  });

  it('sends the prompt through stdin, never on the command line', async () => {
    const { generate } = await loadOn('linux');
    const prompt = 'Task 1:\nsay "hi" & del *.* `rm -rf` $(whoami)\n' + 'long '.repeat(2000);
    const result = generate({ prompt });
    const child = await started();
    await child.exit({ stdout: 'x = 1' });
    await result;
    expect(child.stdinText).toBe(prompt);
    expect(child.stdinEnded).toBe(true);
    expect(spawn.mock.calls[0][1].join(' ')).not.toContain('Task 1');
  });

  it('resolves with the answer, ending in exactly one line break', async () => {
    const { generate } = await loadOn('linux');
    const result = generate();
    await (await started()).exit({ stdout: '\ndef f():\n    return 1\n\n\n' });
    await expect(result).resolves.toBe('\ndef f():\n    return 1\n');
  });

  it('collects an answer that arrives in several pieces', async () => {
    const { generate } = await loadOn('linux');
    const result = generate();
    const child = await started();
    child.stdout.write('def f():\n');
    child.stdout.write('    return 1');
    await child.exit({ stdout: '\n' });
    await expect(result).resolves.toBe('def f():\n    return 1\n');
  });

  it('uses the configured Claude path', async () => {
    const { generate } = await loadOn('darwin');
    void generate({ claudePath: '/Users/me/.local/bin/claude' });
    expect(spawn.mock.calls[0][0]).toBe('/Users/me/.local/bin/claude');
  });
});

describe('generateCode: uses the Claude subscription, not API credits', () => {
  it('removes ANTHROPIC_API_KEY from the environment and keeps everything else', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'sk-ant-test');
    vi.stubEnv('FAKE_IT_TEST_VARIABLE', 'kept');
    const { generate } = await loadOn('linux');
    void generate();
    const env: NodeJS.ProcessEnv = spawn.mock.calls[0][2].env;
    expect(Object.keys(env).map(name => name.toUpperCase())).not.toContain('ANTHROPIC_API_KEY');
    expect(env.FAKE_IT_TEST_VARIABLE).toBe('kept');
    expect(process.env.ANTHROPIC_API_KEY).toBe('sk-ant-test');
  });

  it('removes the API key whatever the letter case of its name', async () => {
    vi.stubEnv('Anthropic_Api_Key', 'sk-ant-test');
    const { generate } = await loadOn('win32');
    void generate();
    const env: NodeJS.ProcessEnv = spawn.mock.calls[0][1].env;
    expect(Object.keys(env).map(name => name.toUpperCase())).not.toContain('ANTHROPIC_API_KEY');
  });
});

describe('generateCode: isolation from the personal Claude Code setup', () => {
  it.each(["error: unknown option '--safe-mode'", 'Error: unrecognized arguments: --no-session-persistence'])(
    'retries without the isolation flags when Claude Code is too old to know them (%s)',
    async stderr => {
      const { generate } = await loadOn('linux');
      const result = generate({ prompt: 'the prompt' });
      await (await started(0)).exit({ stderr, code: 1 });
      const retry = await started(1);
      await retry.exit({ stdout: 'x = 1\n' });

      await expect(result).resolves.toBe('x = 1\n');
      expect(spawn.mock.calls[0][1]).toEqual(expect.arrayContaining(ISOLATION_FLAGS));
      const retryArgs: string[] = spawn.mock.calls[1][1];
      expect(retryArgs).not.toContain('--safe-mode');
      expect(retryArgs).not.toContain('--no-session-persistence');
      expect(retryArgs).toEqual(spawn.mock.calls[0][1].slice(0, 9));
      expect(retry.stdinText).toBe('the prompt');
    }
  );

  it('does not retry on other errors', async () => {
    const { generate } = await loadOn('linux');
    const result = generate();
    await (await started()).exit({ stderr: 'Not logged in · Please run /login\n', code: 1 });
    await expect(result).rejects.toThrow('Not logged in · Please run /login');
    expect(spawn).toHaveBeenCalledTimes(1);
  });
});

describe('generateCode: errors', () => {
  it('reports what Claude Code wrote to stderr', async () => {
    const { generate } = await loadOn('linux');
    const result = generate();
    await (await started()).exit({ stdout: 'partial', stderr: '  Usage limit reached  ', code: 1 });
    await expect(result).rejects.toThrow(/^Usage limit reached$/);
  });

  it('reports stdout when stderr is empty', async () => {
    const { generate } = await loadOn('linux');
    const result = generate();
    await (await started()).exit({ stdout: 'API Error: 500\n', code: 1 });
    await expect(result).rejects.toThrow(/^API Error: 500$/);
  });

  it('reports the exit code when Claude Code printed nothing', async () => {
    const { generate } = await loadOn('linux');
    const result = generate();
    await (await started()).exit({ code: 2 });
    await expect(result).rejects.toThrow('Claude Code exited with code 2.');
  });

  it('treats an empty answer as an error', async () => {
    const { generate } = await loadOn('linux');
    const result = generate();
    await (await started()).exit({ stdout: '  \n\n', code: 0 });
    await expect(result).rejects.toThrow('Claude Code exited with code 0.');
  });

  it.each([
    ['linux', 'which claude'],
    ['darwin', 'which claude'],
    ['win32', 'where claude'],
  ] as const)('explains how to set fakeIt.claudePath when Claude Code is not found (%s)', async (platform, lookup) => {
    const { generate } = await loadOn(platform);
    const result = generate({ claudePath: 'claude' });
    const child = await started();
    child.emit('error', Object.assign(new Error('spawn claude ENOENT'), { code: 'ENOENT' }));
    await expect(result).rejects.toThrow(
      `Could not start "claude" (spawn claude ENOENT). Make sure Claude Code is installed, or set its full path (from \`${lookup}\`) in the "fakeIt.claudePath" setting.`
    );
  });

  it('recognizes "command not found" from cmd.exe on Windows (exit code 9009)', async () => {
    const { generate } = await loadOn('win32');
    const result = generate({ claudePath: 'claude' });
    await (await started()).exit({ stderr: "'claude' is not recognized as an internal or external command", code: 9009 });
    await expect(result).rejects.toThrow('Could not start "claude" (command not found).');
  });

  it('survives Claude Code closing its input early', async () => {
    const { generate } = await loadOn('linux');
    const result = generate();
    const child = await started();
    child.stdin.emit('error', new Error('write EPIPE'));
    await child.exit({ stderr: 'crashed', code: 1 });
    await expect(result).rejects.toThrow('crashed');
  });
});

describe('generateCode: cancelling', () => {
  it('stops Claude Code and rejects with a cancellation error', async () => {
    const { generate, source, vscode } = await loadOn('linux');
    const result = generate();
    const child = await started();
    source.cancel();
    expect(child.kill).toHaveBeenCalled();
    await expect(result).rejects.toBeInstanceOf(vscode.CancellationError);
  });

  it('does not retry after a cancellation', async () => {
    const { generate, source, vscode } = await loadOn('linux');
    const result = generate();
    await started();
    source.cancel();
    await expect(result).rejects.toBeInstanceOf(vscode.CancellationError);
    expect(spawn).toHaveBeenCalledTimes(1);
  });

  it('stops the whole process tree on Windows, where Claude Code runs inside a shell', async () => {
    const { generate, source } = await loadOn('win32');
    void generate().catch(() => undefined);
    await started();
    source.cancel();
    expect(spawn).toHaveBeenLastCalledWith('taskkill', ['/pid', '4321', '/t', '/f']);
  });

  it('does not stop anything when cancelled after the answer arrived', async () => {
    const { generate, source } = await loadOn('linux');
    const result = generate();
    const child = await started();
    await child.exit({ stdout: 'x = 1' });
    await result;
    source.cancel();
    expect(child.kill).not.toHaveBeenCalled();
  });
});

describe('generateCode: Windows', () => {
  it('starts Claude Code through the shell, so claude.cmd from npm works', async () => {
    const { generate } = await loadOn('win32');
    void generate({ cwd: 'C:\\work' });
    const [commandLine, options] = spawn.mock.calls[0];
    expect(typeof commandLine).toBe('string');
    expect(options.shell).toBe(true);
    expect(options.cwd).toBe('C:\\work');
    expect(commandLine).toMatch(/^claude -p --output-format text --tools Read Glob Grep --append-system-prompt "[^"]+" --safe-mode --no-session-persistence$/);
  });

  it('quotes a Claude path that contains spaces', async () => {
    const { generate } = await loadOn('win32');
    void generate({ claudePath: 'C:\\Program Files\\Claude\\claude.cmd' });
    expect(spawn.mock.calls[0][0]).toMatch(/^"C:\\Program Files\\Claude\\claude\.cmd" -p /);
  });

  it('keeps the prompt off the shell command line', async () => {
    const { generate } = await loadOn('win32');
    const result = generate({ prompt: 'echo "%PATH%" & calc' });
    const child = await started();
    expect(spawn.mock.calls[0][0]).not.toContain('calc');
    await child.exit({ stdout: 'ok' });
    await result;
    expect(child.stdinText).toBe('echo "%PATH%" & calc');
  });
});
