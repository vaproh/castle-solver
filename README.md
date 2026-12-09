<p align="center">
  <img src="assets/banner.svg" alt="castle-solver — invisible Playwright for Castle-gated logins" width="100%">
</p>

<h1 align="center">castle-solver</h1>

<p align="center">
  <strong>A free, portable solver for Castle-gated logins.</strong><br>
  It drives a real invisible Chrome, lets the real Castle SDK run, and returns the session cookies.
</p>

<p align="center">
  <a href="https://github.com/vaproh/castle-solver/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/vaproh/castle-solver/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/vaproh/castle-solver/actions/workflows/release.yml"><img alt="Release" src="https://github.com/vaproh/castle-solver/actions/workflows/release.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/github/license/vaproh/castle-solver"></a>
  <a href="https://github.com/vaproh/castle-solver/pkgs/container/castle-solver"><img alt="GHCR" src="https://img.shields.io/badge/ghcr.io-castle--solver-2496ED?logo=docker&logoColor=white"></a>
  <img alt="Node >= 20" src="https://img.shields.io/badge/node-%3E%3D20-339933?logo=node.js&logoColor=white">
  <img alt="Playwright" src="https://img.shields.io/badge/playwright-1.62-2EAD33?logo=playwright&logoColor=white">
  <img alt="gRPC" src="https://img.shields.io/badge/gRPC-1.85-244c5a?logo=google&logoColor=white">
</p>

> **Not a token forge.** A browserless Castle token can be minted, but X's risk engine refuses it for real accounts. A real Chrome passes because the real SDK runs in a real browser. This project packages that proven path as a clean gRPC service and CLI.

---

## Why

X's login is gated by [Castle](https://castle.io). The Castle SDK gathers device and behavioural signals from the page, mints a **client-side token**, and X forwards it to Castle's risk engine along with the request's IP, TLS fingerprint, headers and session history.

A token that is structurally perfect but came from a Node sandbox or a Go process disagrees with the request around it. X answers **“We've temporarily limited your login.”**

The reliable path is the one this project uses:

```text
real Chrome → real page → real Castle SDK → real token → login → cookies
```

No paid Castle API. No bundled Chromium. No token replay.

## Features

|                       |                                                                                                                 |
| --------------------- | --------------------------------------------------------------------------------------------------------------- |
| 🧠 **Free**           | No paid solver, no API key. The browser does the work.                                                          |
| 👻 **Invisible**      | Headless Chrome with the measured headless fixes. `--no-headless` when you need to watch.                       |
| 🔌 **Portable**       | gRPC service for any language, plus a TypeScript CLI.                                                           |
| 🧾 **Cookie-ready**   | Writes `auth_token`, `ct0`, `twid` as JSON and as a Cookie header line.                                         |
| 🏷️ **Clear statuses** | `OK`, `CODE_REQUIRED`, `BAD_PASSWORD`, `NOT_FOUND`, `LIMITED`, `SUSPENDED`, `RATE_LIMITED`, `UNKNOWN`, `ERROR`. |
| ♻️ **Resumable**      | `--skip` reads a previous results file so 2FA/bad-password/known accounts are not retried.                      |
| 🧪 **Tested**         | Unit tests for CSV, statuses, skip logic and batch output; CI on Node 20 and 22.                                |
| 🐳 **Docker**         | A Chrome-equipped image, GHCR publishing and a `docker compose` example.                                        |

## How it works

```mermaid
flowchart LR
  A[pairs.csv] --> B[castle-solver CLI]
  B --> C[gRPC service]
  C --> D[Invisible Chrome]
  D --> E[Castle SDK]
  E --> F[X login]
  F --> G{auth_token?}
  G -->|yes| H[cookies.json<br/>cookies.txt]
  G -->|no| I[status + snippet]
```

The CLI can run the browser locally (`--local`) or forward each login to a service (`serve` + `--addr`). Both share the same engine in `src/browser.ts`.

## Quick start

**Requirements:** Node.js 20+, Google Chrome (or Chromium) installed.

```bash
git clone https://github.com/vaproh/castle-solver.git
cd castle-solver
npm install
npm run build
```

Create `pairs.csv`:

```csv
login,password
your_handle,your_password
```

Run one login locally:

```bash
node dist/cli.js login --local --in pairs.csv --limit 1 --out data
```

The browser is invisible by default. To watch it:

```bash
node dist/cli.js login --local --in pairs.csv --limit 1 --no-headless
```

## gRPC

Start the service once:

```bash
node dist/cli.js serve --listen 0.0.0.0:50051
```

Check it:

```bash
node dist/cli.js health --addr localhost:50051
# ok 0.1.0
```

Send a batch through it:

```bash
node dist/cli.js login --addr localhost:50051 --in pairs.csv --limit 10
```

The contract is [`proto/castle/v1/solver.proto`](proto/castle/v1/solver.proto):

```proto
service CastleSolver {
  rpc Login(LoginRequest) returns (LoginResponse);
  rpc Health(HealthRequest) returns (HealthResponse);
}
```

`grpcurl`:

```bash
grpcurl -plaintext \
  -d '{"login":"your_handle","password":"your_password"}' \
  localhost:50051 castle.v1.CastleSolver/Login
```

See [`docs/grpc.md`](docs/grpc.md) for Go, Node and Python client examples.

## Statuses

| Status          | Meaning                                                             |
| --------------- | ------------------------------------------------------------------- |
| `OK`            | Session captured; `auth_token`, `ct0` and `twid` are in the output. |
| `CODE_REQUIRED` | Password accepted; X sent an email/SMS security code. Not solved.   |
| `BAD_PASSWORD`  | Password rejected.                                                  |
| `NOT_FOUND`     | No active account for that login.                                   |
| `LIMITED`       | Castle/device refusal (“temporarily limited”).                      |
| `SUSPENDED`     | Account suspended or locked.                                        |
| `RATE_LIMITED`  | X said too many attempts.                                           |
| `UNKNOWN`       | Page did not match a known outcome.                                 |
| `ERROR`         | Browser, navigation or selector error.                              |

A batch stops on `LIMITED` or `RATE_LIMITED`.

## Skip 2FA and known failures

`--skip` reads a previous `results-*.csv` or `cookies-*.json` and filters by status. The default skipped statuses are:

```text
OK,CODE_REQUIRED,BAD_PASSWORD,NOT_FOUND,SUSPENDED,LIMITED,RATE_LIMITED
```

```bash
node dist/cli.js login \
  --local \
  --in pairs.csv \
  --skip data/results-2026-12-09T18-00-00.csv \
  --limit 10
```

Only `ERROR` and `UNKNOWN` are retried.

## Outputs

All files are written with mode `0600`:

```text
data/
├── cookies-<timestamp>.json   # [{ login, auth_token, ct0, twid }]
├── cookies-<timestamp>.txt    # auth_token=…; ct0=…; twid=…
└── results-<timestamp>.csv    # login,status,message,snippet,elapsed_ms
```

Feed the `.txt` to any cookie checker:

```bash
checker run x data/cookies-2026-12-09T18-00-00.txt
```

## Configuration

| Variable                   | Default         | Meaning                              |
| -------------------------- | --------------- | ------------------------------------ |
| `CHROME_PATH`              | platform Chrome | Chrome/Chromium binary               |
| `CASTLE_SOLVER_NO_SANDBOX` | unset           | `1` adds `--no-sandbox` (containers) |

CLI flags are documented in [`docs/cli.md`](docs/cli.md). The important ones:

| Flag                 | Meaning                                          |
| -------------------- | ------------------------------------------------ |
| `--in FILE`          | CSV with `login` and `password` columns          |
| `--local`            | Run Chrome in the CLI process                    |
| `--addr ADDRESS`     | gRPC service address (default `localhost:50051`) |
| `--out DIR`          | Output directory                                 |
| `--limit N`          | Attempt at most N pairs; `0` = all               |
| `--skip FILE`        | Previous results to avoid retrying               |
| `--skip-status LIST` | Statuses to skip                                 |
| `--proxy URL`        | HTTP proxy                                       |
| `--chrome PATH`      | Chrome/Chromium binary                           |
| `--no-headless`      | Visible Chrome                                   |
| `--dry-run`          | Parse and print the selection                    |

## Docker

Pull the published image:

```bash
docker pull ghcr.io/vaproh/castle-solver:latest
docker run --rm -p 50051:50051 ghcr.io/vaproh/castle-solver:latest
```

Tags: `latest` and `main` from the default branch, `0.1.1`, `0.1` and `v0.1.1` from the release tag. The image has Google Chrome and the `--no-sandbox` container setting.

Build it locally:

```bash
docker build -t castle-solver .
docker run --rm -p 50051:50051 castle-solver
```

Or:

```bash
docker compose up --build
```

The service listens on `0.0.0.0:50051`.

## Architecture

| Path                           | Responsibility                                                  |
| ------------------------------ | --------------------------------------------------------------- |
| `src/browser.ts`               | Invisible Chrome, headless fixes, login form, cookie extraction |
| `src/classify.ts`              | Page text + cookies to a stable status                          |
| `src/csv.ts`                   | Input parsing, skip filtering                                   |
| `src/run.ts`                   | Sequential batch, stop on limits, output files                  |
| `src/grpc.ts`                  | gRPC service, semaphore, client                                 |
| `src/cli.ts`                   | `serve`, `login`, `health`                                      |
| `proto/castle/v1/solver.proto` | Portable service contract                                       |

Read [`docs/architecture.md`](docs/architecture.md) for the full flow, the retry policy and the headless measurements.

## FAQ

<details>
<summary><strong>Is this a pure Castle token solver?</strong></summary>

No. A pure token mint is structurally possible, but X's server-side risk score refuses it for real accounts. This project drives a real browser, which is the part that passes today.
</details>

<details>
<summary><strong>Does it solve 2FA?</strong></summary>

No. `CODE_REQUIRED` means the password was accepted and X sent a code to the masked email or phone. The tool cannot read that inbox. Rerun with `--skip` so those accounts are not retried.
</details>

<details>
<summary><strong>Does it work through a proxy?</strong></summary>

`--proxy` is supported, but direct worked best in testing; the residential proxy used during development served a blank login page to Chrome. If the form never appears, try direct or another proxy.
</details>

<details>
<summary><strong>Why not use a Go chromedp port?</strong></summary>

A chromedp prototype was built and abandoned: the current X login page needs Playwright’s role locators, fill semantics and retry on inert dialogs. Playwright is the smaller, more reliable path, so the repo intentionally uses it.
</details>

<details>
<summary><strong>Is it free?</strong></summary>

Yes. No paid Castle API, no hosted solver. You provide the machine and Chrome.
</details>

## Documentation

- [Architecture and the Castle flow](docs/architecture.md)
- [gRPC API and client examples](docs/grpc.md)
- [CLI reference](docs/cli.md)
- [Troubleshooting](docs/troubleshooting.md)
- [Contributing](CONTRIBUTING.md)
- [Security policy](SECURITY.md)
- [Agent guide](AGENTS.md)

## Prior art and credits

This project was informed by public Castle research and by the open-source `free-twitter-api` browser-login work. The implementation here is original TypeScript: Playwright’s role locators, the measured headless corrections, the retry on inert dialogs, and the gRPC service are this repository’s own code. Thanks to the researchers who documented Castle’s client-side token and the browser signals it scores.

## Legal

For **authorized testing only**. Use accounts you own or have explicit permission to test. Do not use this project for credential stuffing, account takeover, spam or any activity that violates X's Terms of Service or applicable law. You are responsible for the accounts, credentials and data you process.

Not affiliated with X Corp. or Castle.io.

## License

[MIT](LICENSE) © 2026 vaproh
