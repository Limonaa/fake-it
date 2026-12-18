import { beforeEach, describe, expect, it } from 'vitest';
import { CANCEL_COMMAND, Spinner } from '../src/spinner';
import { mock, type CancellationToken } from './mocks/vscode';

beforeEach(() => mock.reset());

/* A task that stays pending until the test settles it. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('Spinner (discreet mode while Claude is generating)', () => {
  it('is a small spinning icon in the status bar that cancels when clicked', () => {
    const spinner = new Spinner();
    const [item] = mock.state.statusBarItems;
    expect(item.text).toBe('$(loading~spin)');
    expect(item.text).not.toMatch(/fake/i);
    expect(item.command).toBe(CANCEL_COMMAND);
    expect(item.tooltip).toMatch(/cancel/i);
    expect(item.visible).toBe(false);
    spinner.dispose();
  });

  it('is shown while the task runs and hidden when it finishes', async () => {
    const spinner = new Spinner();
    const [item] = mock.state.statusBarItems;
    const task = deferred<string>();
    const run = spinner.run(() => task.promise);
    expect(item.visible).toBe(true);
    task.resolve('code');
    await expect(run).resolves.toBe('code');
    expect(item.visible).toBe(false);
  });

  it('is hidden when the task fails, and passes the error on', async () => {
    const spinner = new Spinner();
    const [item] = mock.state.statusBarItems;
    const run = spinner.run(() => Promise.reject(new Error('limit reached')));
    await expect(run).rejects.toThrow('limit reached');
    expect(item.visible).toBe(false);
  });

  it('cancels the task token when cancelled (clicked)', async () => {
    const spinner = new Spinner();
    let token: CancellationToken | undefined;
    const task = deferred<void>();
    const run = spinner.run(t => {
      token = t as unknown as CancellationToken;
      return task.promise;
    });
    expect(token?.isCancellationRequested).toBe(false);
    spinner.cancel();
    expect(token?.isCancellationRequested).toBe(true);
    task.resolve();
    await run;
  });

  it('cancels a previous generation when a new one starts, and stays visible for the new one', async () => {
    const spinner = new Spinner();
    const [item] = mock.state.statusBarItems;
    const tokens: CancellationToken[] = [];
    const first = deferred<string>();
    const second = deferred<string>();
    const firstRun = spinner.run(t => (tokens.push(t as unknown as CancellationToken), first.promise));
    const secondRun = spinner.run(t => (tokens.push(t as unknown as CancellationToken), second.promise));

    expect(tokens[0].isCancellationRequested).toBe(true);
    expect(tokens[1].isCancellationRequested).toBe(false);

    first.resolve('old');
    await firstRun;
    expect(item.visible).toBe(true);

    second.resolve('new');
    await expect(secondRun).resolves.toBe('new');
    expect(item.visible).toBe(false);
  });

  it('does nothing when cancelled while idle', () => {
    const spinner = new Spinner();
    expect(() => spinner.cancel()).not.toThrow();
  });

  it('cancels a running task and removes the icon when disposed', () => {
    const spinner = new Spinner();
    const [item] = mock.state.statusBarItems;
    let token: CancellationToken | undefined;
    void spinner.run(t => {
      token = t as unknown as CancellationToken;
      return new Promise(() => undefined);
    });
    spinner.dispose();
    expect(token?.isCancellationRequested).toBe(true);
    expect(item.disposed).toBe(true);
  });
});
