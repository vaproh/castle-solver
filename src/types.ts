/** Stable login statuses shared by the CLI, the gRPC service and the tests. */
export const STATUS = {
  OK: 'OK',
  CODE_REQUIRED: 'CODE_REQUIRED',
  BAD_PASSWORD: 'BAD_PASSWORD',
  NOT_FOUND: 'NOT_FOUND',
  LIMITED: 'LIMITED',
  SUSPENDED: 'SUSPENDED',
  RATE_LIMITED: 'RATE_LIMITED',
  UNKNOWN: 'UNKNOWN',
  ERROR: 'ERROR',
} as const;

export type Status = (typeof STATUS)[keyof typeof STATUS];

/** One login/password row. */
export interface Pair {
  login: string;
  password: string;
}

/** Browser settings for one login. */
export interface BrowserOptions {
  /** Chrome/Chromium binary. Empty uses the platform default. */
  chromePath?: string;
  /** Run without a visible window. The tested default. */
  headless: boolean;
  /** HTTP proxy, e.g. http://user:pass@host:port. */
  proxy?: string;
  /** Per-page operation timeout. Defaults to 60s. */
  timeoutMs?: number;
}

/** Outcome of one login. Tokens are only set when status is OK. */
export interface LoginResult {
  status: Status;
  authToken?: string;
  ct0?: string;
  twid?: string;
  message: string;
  snippet: string;
  elapsedMs: number;
}

/** One row in the batch results file. */
export interface BatchResult {
  login: string;
  status: Status;
  message: string;
  snippet: string;
  elapsedMs: number;
}

/** A captured live session, ready for a cookie checker. */
export interface Cookie {
  login: string;
  auth_token: string;
  ct0: string;
  twid?: string;
}

/** Batch run settings. */
export interface RunOptions {
  outDir: string;
  delayMs: number;
  browser: BrowserOptions;
}

/** What a batch produced. */
export interface RunSummary {
  results: BatchResult[];
  cookies: Cookie[];
}
