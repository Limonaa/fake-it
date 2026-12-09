import { ChildProcessWithoutNullStreams, spawn, SpawnOptionsWithoutStdio } from 'child_process';
import * as vscode from 'vscode';

// Kept on one line and free of double quotes: on Windows it is passed through cmd.exe.
const SYSTEM_PROMPT = [
  'Output only the source code, exactly as it should appear in the file.',
  'Write no comments of any kind: no line comments, no block comments, no docstrings, no commented-out code.',
  'Add nothing the task does not ask for: no example usage, no tests, no demo output, no extra helper code.',
  'Do not write explanations or any text before or after the code, and do not use Markdown code fences.',
  'Do not create or modify any files.',
].join(' ');

/**
 * Keep the headless run independent of the user's own Claude Code setup (their
 * CLAUDE.md, output styles, hooks...), which could ask for comments or prose,
 * and keep these runs out of their session history. Older Claude Code versions
 * do not know these flags, so the call is retried without them.
 */
const ISOLATION_FLAGS = ['--safe-mode', '--no-session-persistence'];

/** Exit code of `cmd.exe` when the command does not exist. */
const WINDOWS_COMMAND_NOT_FOUND = 9009;

const isWindows = process.platform === 'win32';

/** Claude may read the workspace (e.g. a task description) but never change it. */
const READ_ONLY_TOOLS = ['Read', 'Glob', 'Grep'];

export interface GenerateCodeOptions {
  prompt: string;
  claudePath: string;
  cwd?: string;
  token: vscode.CancellationToken;
}

/**
 * Runs Claude Code in headless mode (`claude -p`) and resolves with its answer.
 * This uses the signed-in Claude subscription instead of pay-as-you-go API billing.
 */
export async function generateCode(options: GenerateCodeOptions): Promise<string> {
  const args = [
    '-p',
    '--output-format', 'text',
    '--tools', ...READ_ONLY_TOOLS,
    '--append-system-prompt', SYSTEM_PROMPT,
  ];
  try {
    return await runClaude([...args, ...ISOLATION_FLAGS], options);
  } catch (error) {
    if (error instanceof Error && /unknown option|unrecognized/i.test(error.message)) {
      return runClaude(args, options);
    }
    throw error;
  }
}

function runClaude(args: string[], { prompt, claudePath, cwd, token }: GenerateCodeOptions): Promise<string> {
  const env = environmentWithoutApiKey();

  return new Promise((resolve, reject) => {
    const child = startProcess(claudePath, args, { cwd, env });
    const cancellation = token.onCancellationRequested(() => killProcessTree(child));

    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => (stdout += chunk));
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => (stderr += chunk));
    child.stdin.on('error', () => { /* reported through the 'error' / 'close' events */ });

    child.on('error', error => {
      cancellation.dispose();
      reject(new Error(notFoundMessage(claudePath, error.message)));
    });

    child.on('close', exitCode => {
      cancellation.dispose();
      if (token.isCancellationRequested) {
        reject(new vscode.CancellationError());
      } else if (exitCode === WINDOWS_COMMAND_NOT_FOUND) {
        reject(new Error(notFoundMessage(claudePath, 'command not found')));
      } else if (exitCode === 0 && stdout.trim()) {
        resolve(stdout.trimEnd() + '\n');
      } else {
        reject(new Error(stderr.trim() || stdout.trim() || `Claude Code exited with code ${exitCode}.`));
      }
    });

    // The prompt goes through stdin, so it never needs shell quoting.
    child.stdin.end(prompt);
  });
}

/**
 * On Windows, Claude Code installed through npm is a `claude.cmd` script, which
 * can only be started through a shell. None of the arguments contain double
 * quotes, so wrapping each one in quotes is enough.
 */
function startProcess(command: string, args: string[], options: SpawnOptionsWithoutStdio): ChildProcessWithoutNullStreams {
  if (!isWindows) {
    return spawn(command, args, options);
  }
  const quote = (value: string) => (/[\s"]/.test(value) ? `"${value}"` : value);
  return spawn([command, ...args].map(quote).join(' '), { ...options, shell: true });
}

/**
 * Without an API key in the environment, Claude Code uses the subscription login.
 * Variable names are case-insensitive on Windows, so match them that way.
 */
function environmentWithoutApiKey(): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(process.env).filter(([name]) => name.toUpperCase() !== 'ANTHROPIC_API_KEY')
  );
}

/** On Windows the child is a shell, so its whole process tree has to be stopped. */
function killProcessTree(child: ChildProcessWithoutNullStreams): void {
  if (isWindows && child.pid !== undefined) {
    spawn('taskkill', ['/pid', String(child.pid), '/t', '/f']);
  } else {
    child.kill();
  }
}

function notFoundMessage(claudePath: string, reason: string): string {
  const lookup = isWindows ? 'where claude' : 'which claude';
  return `Could not start "${claudePath}" (${reason}). ` +
    `Make sure Claude Code is installed, or set its full path (from \`${lookup}\`) in the "fakeIt.claudePath" setting.`;
}
