import { chmod, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  STATUS,
  type BatchResult,
  type BrowserOptions,
  type Cookie,
  type LoginResult,
  type Pair,
  type RunOptions,
  type RunSummary,
} from './types.js';

/** A login implementation: the local browser or a gRPC client. */
export type LoginFn = (
  login: string,
  password: string,
  opts: BrowserOptions,
) => Promise<LoginResult>;

/**
 * Run a batch sequentially. It stops on LIMITED/RATE_LIMITED, writes the
 * cookie JSON/TXT and the results CSV, and returns everything it attempted.
 */
export async function runBatch(
  fn: LoginFn,
  pairs: Pair[],
  opts: RunOptions,
  log: (line: string) => void = () => {},
): Promise<RunSummary> {
  const results: BatchResult[] = [];
  const cookies: Cookie[] = [];

  for (let i = 0; i < pairs.length; i++) {
    const pair = pairs[i];
    const result = await fn(pair.login, pair.password, opts.browser);
    results.push({
      login: pair.login,
      status: result.status,
      message: result.message,
      snippet: result.snippet,
      elapsedMs: result.elapsedMs,
    });
    if (result.status === STATUS.OK) {
      cookies.push({
        login: pair.login,
        auth_token: result.authToken ?? '',
        ct0: result.ct0 ?? '',
        twid: result.twid,
      });
    }
    log(`${i + 1}/${pairs.length} ${pair.login} => ${result.status} :: ${result.message}`);
    if (result.status === STATUS.LIMITED || result.status === STATUS.RATE_LIMITED) {
      log('stopping: X limited this client/IP');
      break;
    }
    if (i < pairs.length - 1 && opts.delayMs > 0) {
      await sleep(opts.delayMs);
    }
  }

  await writeOutputs(opts.outDir, results, cookies);
  return { results, cookies };
}

async function writeOutputs(dir: string, results: BatchResult[], cookies: Cookie[]): Promise<void> {
  await mkdir(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const jsonPath = join(dir, `cookies-${stamp}.json`);
  const txtPath = join(dir, `cookies-${stamp}.txt`);
  const csvPath = join(dir, `results-${stamp}.csv`);

  await writeFile(jsonPath, `${JSON.stringify(cookies, null, 2)}\n`, { mode: 0o600 });
  await chmod(jsonPath, 0o600);

  const lines = cookies.map((cookie) => {
    const parts = [`auth_token=${cookie.auth_token}`, `ct0=${cookie.ct0}`];
    if (cookie.twid) {
      parts.push(`twid=${cookie.twid}`);
    }
    return parts.join('; ');
  });
  await writeFile(txtPath, lines.length > 0 ? `${lines.join('\n')}\n` : '', { mode: 0o600 });
  await chmod(txtPath, 0o600);

  const csv = [
    'login,status,message,snippet,elapsed_ms',
    ...results.map((r) =>
      [r.login, r.status, r.message, r.snippet, String(r.elapsedMs)].map(csvEscape).join(','),
    ),
  ].join('\n');
  await writeFile(csvPath, `${csv}\n`, { mode: 0o600 });
  await chmod(csvPath, 0o600);
}

function csvEscape(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
