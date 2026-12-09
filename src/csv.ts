import { readFile } from 'node:fs/promises';
import type { Pair } from './types.js';

/** Statuses that should not be retried on a rerun. */
export const DEFAULT_SKIP_STATUSES =
  'OK,CODE_REQUIRED,BAD_PASSWORD,NOT_FOUND,SUSPENDED,LIMITED,RATE_LIMITED';

/** Minimal RFC 4180-ish CSV parser; enough for login/password files. */
export function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch !== '\r') {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** Read a CSV with login and password columns. Header order is flexible. */
export async function readPairs(path: string): Promise<Pair[]> {
  const rows = parseCSV(await readFile(path, 'utf8'));
  if (rows.length < 2) {
    throw new Error(`${path} has no data rows`);
  }
  const header = normalizeHeader(rows[0]);
  const iLogin = header.indexOf('login');
  const iPassword = header.indexOf('password');
  if (iLogin < 0 || iPassword < 0) {
    throw new Error(`${path} needs login and password columns`);
  }
  const pairs: Pair[] = [];
  for (const row of rows.slice(1)) {
    const login = (row[iLogin] ?? '').trim();
    const password = row[iPassword] ?? '';
    if (!login || !password || login.toLowerCase() === 'login') {
      continue;
    }
    pairs.push({ login, password });
  }
  return pairs;
}

/** Read a previous results CSV or JSON into login -> status. */
export async function readSkip(path: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (path.toLowerCase().endsWith('.json')) {
    const data = JSON.parse(await readFile(path, 'utf8')) as Array<{
      login?: string;
      status?: string;
    }>;
    for (const row of data) {
      if (row.login) {
        out.set(row.login.trim().toLowerCase(), (row.status ?? '').trim().toUpperCase());
      }
    }
    return out;
  }
  const rows = parseCSV(await readFile(path, 'utf8'));
  if (rows.length === 0) {
    return out;
  }
  const header = normalizeHeader(rows[0]);
  const iLogin = header.indexOf('login');
  const iStatus = header.indexOf('status');
  if (iLogin < 0 || iStatus < 0) {
    throw new Error(`${path} needs login and status columns`);
  }
  for (const row of rows.slice(1)) {
    if ((row[iLogin] ?? '') !== '') {
      out.set(row[iLogin].trim().toLowerCase(), (row[iStatus] ?? '').trim().toUpperCase());
    }
  }
  return out;
}

/** Remove logins whose recorded status is in the skip set. */
export function filterPairs(
  pairs: Pair[],
  skip: Map<string, string>,
  statuses: Set<string>,
): Pair[] {
  if (skip.size === 0) {
    return pairs;
  }
  return pairs.filter((pair) => {
    const status = skip.get(pair.login.toLowerCase());
    return !(status && statuses.has(status));
  });
}

/** Parse a comma-separated status list. */
export function parseStatuses(value: string): Set<string> {
  return new Set(
    value
      .split(',')
      .map((part) => part.trim().toUpperCase())
      .filter(Boolean),
  );
}

function normalizeHeader(row: string[]): string[] {
  return row.map((h) =>
    h
      .replace(/^\ufeff/, '')
      .trim()
      .toLowerCase(),
  );
}
