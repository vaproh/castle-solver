import { Command } from 'commander';
import { loginWithBrowser } from './browser.js';
import { DEFAULT_SKIP_STATUSES, filterPairs, parseStatuses, readPairs, readSkip } from './csv.js';
import { createServer, SolverClient, startServer } from './grpc.js';
import { runBatch, type LoginFn } from './run.js';
import type { BrowserOptions, Pair } from './types.js';
import { VERSION } from './version.js';

const program = new Command();

program
  .name('castle-solver')
  .description('A free, invisible-Playwright solver for Castle-gated logins. gRPC service + CLI.')
  .version(VERSION);

program
  .command('serve')
  .description('run the gRPC service')
  .option('--listen <address>', 'gRPC listen address', '0.0.0.0:50051')
  .option('--chrome <path>', 'Chrome/Chromium binary', process.env.CHROME_PATH)
  .option('--proxy <url>', 'default HTTP proxy for every login')
  .option('--timeout <seconds>', 'per-login timeout', '120')
  .option('--workers <n>', 'simultaneous Chrome instances', '2')
  .option('--no-headless', 'run Chrome with a visible window')
  .action(async (opts) => {
    const server = createServer({
      chromePath: opts.chrome,
      headless: opts.headless,
      proxy: opts.proxy,
      timeoutSeconds: intOr(opts.timeout, 120),
      workers: intOr(opts.workers, 2),
      version: VERSION,
    });
    const port = await startServer(server, opts.listen);
    console.log(`castle-solver gRPC listening on ${opts.listen} (port ${port})`);
    const shutdown = () => server.tryShutdown(() => process.exit(0));
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  });

program
  .command('login')
  .description('log in a CSV of accounts and write cookie files')
  .requiredOption('--in <file>', 'CSV with login and password columns')
  .option('--addr <address>', 'gRPC service address', 'localhost:50051')
  .option('--local', 'run Chrome in this process instead of the service')
  .option('--out <dir>', 'output directory', 'data')
  .option('--limit <n>', 'maximum pairs to attempt; 0 = all', '10')
  .option('--skip <file>', 'previous results CSV/JSON to avoid retrying')
  .option('--skip-status <list>', 'statuses to skip', DEFAULT_SKIP_STATUSES)
  .option('--delay <ms>', 'pause between accounts', '5000')
  .option('--timeout <seconds>', 'per-login timeout', '120')
  .option('--chrome <path>', 'Chrome/Chromium binary', process.env.CHROME_PATH)
  .option('--proxy <url>', 'HTTP proxy')
  .option('--no-headless', 'run Chrome with a visible window')
  .option('--dry-run', 'parse the CSV and print the selection')
  .action(async (opts) => {
    const pairs = await readPairs(opts.in);
    const skip = opts.skip ? await readSkip(opts.skip) : new Map<string, string>();
    let selected = filterPairs(pairs, skip, parseStatuses(opts.skipStatus));
    const limit = intOr(opts.limit, 10);
    if (limit > 0) {
      selected = selected.slice(0, limit);
    }
    if (opts.dryRun) {
      printDryRun(selected, pairs, skip);
      return;
    }

    const browser: BrowserOptions = {
      chromePath: opts.chrome,
      headless: opts.headless,
      proxy: opts.proxy,
      timeoutMs: intOr(opts.timeout, 120) * 1000,
    };
    let client: SolverClient | undefined;
    const loginFn: LoginFn = opts.local
      ? loginWithBrowser
      : (login, password, browserOpts) => {
          client ??= new SolverClient(opts.addr);
          return client.login(login, password, browserOpts);
        };

    try {
      const summary = await runBatch(
        loginFn,
        selected,
        {
          outDir: opts.out,
          delayMs: intOr(opts.delay, 5000),
          browser,
        },
        (line) => console.error(line),
      );
      console.log(`done: ${summary.results.length} attempted, ${summary.cookies.length} live`);
    } finally {
      client?.close();
    }
  });

program
  .command('health')
  .description('check a running service')
  .option('--addr <address>', 'gRPC service address', 'localhost:50051')
  .action(async (opts) => {
    const client = new SolverClient(opts.addr);
    try {
      const res = await client.health();
      console.log(`${res.status} ${res.version}`);
    } finally {
      client.close();
    }
  });

program.parseAsync(process.argv).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});

function intOr(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function printDryRun(selected: Pair[], all: Pair[], skip: Map<string, string>): void {
  console.log(
    `dry run: ${selected.length} of ${all.length} pairs (skip: ${skip.size} logins, ${
      all.length - selected.length
    } filtered)`,
  );
  for (const pair of selected.slice(0, 5)) {
    console.log(`  ${pair.login}`);
  }
}
