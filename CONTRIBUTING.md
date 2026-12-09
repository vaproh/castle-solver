# Contributing

Thanks for helping. This project is small on purpose: a real browser, a clear status model and a portable gRPC service.

## Setup

```bash
git clone https://github.com/vaproh/castle-solver.git
cd castle-solver
npm install
npm run build
```

Node.js 20+ and an installed Google Chrome are required for the browser path. Unit tests do not need Chrome.

## The gate

Run this before opening a pull request:

```bash
npm run format
npm run lint
npm run typecheck
npm test
npm run build
node dist/cli.js --help
```

All five must pass. CI runs them on Node 20 and 22.

## What to change

| Area                            | Files                   | Tests                                       |
| ------------------------------- | ----------------------- | ------------------------------------------- |
| Login form / headless behaviour | `src/browser.ts`        | `test/browser.integration.test.ts` (opt-in) |
| Status mapping                  | `src/classify.ts`       | `test/classify.test.ts`                     |
| CSV / skip                      | `src/csv.ts`            | `test/csv.test.ts`                          |
| Batch policy / outputs          | `src/run.ts`            | `test/run.test.ts`                          |
| gRPC                            | `src/grpc.ts`, `proto/` | `test/` + `docs/grpc.md`                    |
| CLI                             | `src/cli.ts`            | `npm run dev -- --help`                     |

If X changes the login page, prefer a status that fails closed (`UNKNOWN` or `ERROR`) over a false `OK`.

## Integration test

The browser test is skipped unless opted in:

```bash
CASTLE_SOLVER_INTEGRATION=1 \
CASTLE_TEST_LOGIN=your_handle \
CASTLE_TEST_PASSWORD=your_password \
npm run test:integration
```

Never put real credentials in a commit, an issue or CI. Use `testdata/pairs.example.csv` for synthetics.

## Style

- TypeScript strict mode.
- Prettier for formatting; ESLint for lint.
- Comment the **why**, not the how. A one-line comment is enough for a headless workaround.
- Keep the public surface small. No new dependencies for a few lines.

## Commits and PRs

- One concern per PR.
- Describe the status or flag the change touches.
- Include the test output.
- For a security-sensitive change, read [`SECURITY.md`](SECURITY.md) first.

## Legal

Contributions must keep the project for **authorized testing**. Do not add credential-stuffing, account-takeover or spam features.
