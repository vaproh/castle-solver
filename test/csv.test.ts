import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { filterPairs, parseCSV, parseStatuses, readPairs, readSkip } from '../src/csv.js';

async function tempFile(name: string, content: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'castle-csv-'));
  const path = join(dir, name);
  await writeFile(path, content, { mode: 0o600 });
  return path;
}

describe('parseCSV', () => {
  it('handles BOM, quotes, commas and blank lines', () => {
    const rows = parseCSV('\ufeffLogin,Password\n"user,1","p,w"\n\nlast,pw\n');
    expect(rows).toEqual([['\ufeffLogin', 'Password'], ['user,1', 'p,w'], [''], ['last', 'pw']]);
  });
});

describe('readPairs', () => {
  it('filters the literal login row and blank passwords', async () => {
    const path = await tempFile('pairs.csv', 'login,password\nlogin,ignored\nuser,pass\nempty,\n');
    const pairs = await readPairs(path);
    expect(pairs).toEqual([{ login: 'user', password: 'pass' }]);
  });

  it('rejects a file without a password column', async () => {
    const path = await tempFile('pairs.csv', 'login,host\na,b\n');
    await expect(readPairs(path)).rejects.toThrow('password');
  });
});

describe('readSkip', () => {
  it('reads a results CSV', async () => {
    const path = await tempFile('results.csv', 'login,status\na,CODE_REQUIRED\nb,OK\n');
    const skip = await readSkip(path);
    expect(skip.get('a')).toBe('CODE_REQUIRED');
    expect(skip.get('b')).toBe('OK');
  });

  it('reads a results JSON', async () => {
    const path = await tempFile(
      'results.json',
      JSON.stringify([{ login: 'a', status: 'code_required' }]),
    );
    const skip = await readSkip(path);
    expect(skip.get('a')).toBe('CODE_REQUIRED');
  });
});

describe('filterPairs', () => {
  it('removes only statuses in the skip set', () => {
    const pairs = [
      { login: 'a', password: 'x' },
      { login: 'b', password: 'x' },
      { login: 'c', password: 'x' },
    ];
    const skip = new Map([
      ['a', 'CODE_REQUIRED'],
      ['b', 'OK'],
    ]);
    expect(filterPairs(pairs, skip, parseStatuses('code_required'))).toEqual([
      { login: 'b', password: 'x' },
      { login: 'c', password: 'x' },
    ]);
  });
});
