# AGENTS.md

Guidance for agents and contributors working on **castle-solver**.

## What this project is

A free, portable solver for Castle-gated logins. It drives a **real installed Chrome** through Playwright, lets the real Castle SDK run, fills the login form, and returns the session cookies. It exposes the engine as a gRPC service and a TypeScript CLI.

It is **not** a pure token forge. Browserless tokens are refused by X's risk engine for real accounts; do not replace the browser path with a token generator.

## Layout

```text
src/
  browser.ts    Chrome launch, headless fixes, form fill, cookies, retry on inert
  classify.ts   page text + cookies -> stable status
  csv.ts        CSV parse, read pairs, read/filter skip files
  run.ts        sequential batch, stop on LIMITED/RATE_LIMITED, output files
  grpc.ts       gRPC service, semaphore, SolverClient
  cli.ts        serve / login / health
  types.ts      shared types and STATUS enum
  index.ts      library exports
proto/castle/v1/solver.proto
test/           vitest unit tests (+ optional browser integration test)
docs/           architecture, grpc, cli, troubleshooting
assets/         banner
```

## Commands

```bash
npm install
npm run build          # tsup -> dist/
npm run typecheck      # tsc --noEmit
npm run lint           # eslint
npm test               # vitest run (unit only)
npm run test:integration  # needs CASTLE_TEST_LOGIN/PASSWORD; real browser
npm run format         # prettier --write .
```

The gate before a commit:

```bash
npm run format
npm run lint
npm run typecheck
npm test
npm run build
node dist/cli.js --help
```

## Invariants

- **Real Chrome, not bundled Chromium.** `channel: 'chrome'` or `executablePath` must point at an installed Chrome.
- **Invisible by default.** Headless must keep working. Do not add `--enable-automation`, and keep the Chrome-matching UA.
- **Retry only on `ERROR`.** X sometimes serves a login dialog whose input is inert for that page load; a fresh profile usually gets the normal page. Never retry after a real outcome.
- **Stop on `LIMITED` / `RATE_LIMITED`.** Never loop through a refused client.
- **Do not log passwords, tokens or CUIDs.** Results files carry login, status, message, snippet and elapsed time only. Cookie files are `0600`.
- **`CODE_REQUIRED` is final.** No 2FA solving. `--skip` exists so those accounts are not retried.
- **The proto is the public contract.** `LoginRequest.headed` means “show the window”; the service option is `headless`. Do not rename fields without a major version.
- **No credentials in tests or CI.** Use synthetics (`testdata/pairs.example.csv`). Integration tests are opt-in via env vars.
- **No paid Castle API.** The browser is the only solver.

## Statuses

`OK`, `CODE_REQUIRED`, `BAD_PASSWORD`, `NOT_FOUND`, `LIMITED`, `SUSPENDED`, `RATE_LIMITED`, `UNKNOWN`, `ERROR`.

`classify.ts` is the single source of truth for page-text mapping. Add a test in `test/classify.test.ts` for any new branch.

## Releases

1. Bump `version` in `package.json` and `src/version.ts`.
2. Add a `CHANGELOG.md` entry.
3. Commit, tag `vX.Y.Z`, push the tag.
4. `.github/workflows/release.yml` tests, builds and publishes the `npm pack` tarball to a GitHub Release.
5. Optional: `npm publish` from the same tag.

## Security and legal

Keep credentials out of the repo, issues and logs. The tool is for authorized testing. Do not add features that turn it into credential stuffing, account takeover or spam infrastructure.

## Where to start

- Changing the login flow: `src/browser.ts` + `test/` + `docs/architecture.md`.
- Adding a status: `src/classify.ts` + `test/classify.test.ts` + README status table.
- gRPC changes: `proto/castle/v1/solver.proto`, `src/grpc.ts`, regenerate nothing (the Node client loads the proto at runtime), update `docs/grpc.md`.
