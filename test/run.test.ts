import { mkdtemp, readdir, readFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runBatch, type LoginFn } from '../src/run.js';
import { STATUS, type LoginResult } from '../src/types.js';

function fakeLogin(): LoginFn {
  return async (login): Promise<LoginResult> => {
    switch (login) {
      case 'a':
        return {
          status: STATUS.OK,
          authToken: 'ta',
          ct0: 'ca',
          twid: 'u%3D1',
          message: 'ok',
          snippet: '',
          elapsedMs: 10,
        };
      case 'b':
        return {
          status: STATUS.CODE_REQUIRED,
          message: 'needs code',
          snippet: '',
          elapsedMs: 20,
        };
      default:
        return {
          status: STATUS.LIMITED,
          message: 'limited',
          snippet: '',
          elapsedMs: 30,
        };
    }
  };
}

async function outputFile(dir: string, prefix: string, suffix: string): Promise<string> {
  const entries = await readdir(dir);
  const name = entries.find((entry) => entry.startsWith(prefix) && entry.endsWith(suffix));
  if (!name) {
    throw new Error(`no ${prefix}*${suffix} file in ${dir}`);
  }
  return join(dir, name);
}

describe('runBatch', () => {
  it('writes cookies, cookie headers and results', async () => {
    const outDir = await mkdtemp(join(tmpdir(), 'castle-run-'));
    const summary = await runBatch(
      fakeLogin(),
      [
        { login: 'a', password: 'x' },
        { login: 'b', password: 'x' },
        { login: 'c', password: 'x' },
      ],
      {
        outDir,
        delayMs: 0,
        browser: { headless: true },
      },
    );

    expect(summary.results).toHaveLength(3);
    expect(summary.cookies).toEqual([{ login: 'a', auth_token: 'ta', ct0: 'ca', twid: 'u%3D1' }]);

    const jsonPath = await outputFile(outDir, 'cookies-', '.json');
    const cookies = JSON.parse(await readFile(jsonPath, 'utf8'));
    expect(cookies).toEqual([{ login: 'a', auth_token: 'ta', ct0: 'ca', twid: 'u%3D1' }]);

    const txtPath = await outputFile(outDir, 'cookies-', '.txt');
    expect(await readFile(txtPath, 'utf8')).toBe('auth_token=ta; ct0=ca; twid=u%3D1\n');

    const csvPath = await outputFile(outDir, 'results-', '.csv');
    const csv = await readFile(csvPath, 'utf8');
    expect(csv).toContain('login,status,message,snippet,elapsed_ms');
    expect(csv.split('\n').filter(Boolean)).toHaveLength(4);

    if (process.platform !== 'win32') {
      expect((await stat(jsonPath)).mode & 0o777).toBe(0o600);
      expect((await stat(txtPath)).mode & 0o777).toBe(0o600);
      expect((await stat(csvPath)).mode & 0o777).toBe(0o600);
    }
  });

  it('stops on a rate limit', async () => {
    const outDir = await mkdtemp(join(tmpdir(), 'castle-run-'));
    const summary = await runBatch(
      fakeLogin(),
      [
        { login: 'c', password: 'x' },
        { login: 'a', password: 'x' },
      ],
      {
        outDir,
        delayMs: 0,
        browser: { headless: true },
      },
    );
    expect(summary.results).toHaveLength(1);
    expect(summary.results[0].status).toBe(STATUS.LIMITED);
  });
});
