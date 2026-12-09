# Changelog

All notable changes to this project are documented here. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.1] - 2026-12-09

### Added

- GHCR Docker publishing from CI: `ghcr.io/vaproh/castle-solver` with `latest`, `main`, `0.1` and `0.1.1` tags.
- Release notes are now written into every GitHub Release from `CHANGELOG.md`.

### Changed

- Per-account progress logging was removed; the CLI prints only a final count and the results CSV carries the details. This clears the CodeQL `js/clear-text-logging` alerts.
- GitHub Actions are pinned to current majors (`checkout@v7`, `setup-node@v7`, `action-gh-release@v3`).
- Dependabot is disabled to keep the branch list clean; update dependencies deliberately.

## [0.1.0] - 2026-12-09

### Added

- Invisible Playwright login engine for Castle-gated X logins, driving the real installed Google Chrome.
- Headless fixes measured against Castle: Chrome-matching UA, 1280×800 window, 1920×1080 screen, DPR 1, ANGLE/SwiftShader GL, no automation flag, fresh persistent profile per attempt.
- Retry on the inert-dialog page load, only after `ERROR`.
- Stable statuses: `OK`, `CODE_REQUIRED`, `BAD_PASSWORD`, `NOT_FOUND`, `LIMITED`, `SUSPENDED`, `RATE_LIMITED`, `UNKNOWN`, `ERROR`.
- CSV batch runner with `--skip` and `--skip-status` so 2FA and known failures are not retried.
- Cookie output as JSON and as a `Cookie` header line; results CSV; all files mode `0600`.
- gRPC service (`castle.v1.CastleSolver`) with `Login` and `Health`, a worker semaphore and a `SolverClient`.
- CLI: `serve`, `login` (`--local` or `--addr`), `health`, `--dry-run`, proxy and Chrome path options.
- Docker image with Google Chrome and a `docker compose` example.
- Unit tests for CSV parsing, skip filtering, status classification and batch output.
- CI on Node 20 and 22, CodeQL, Dependabot and a tag-driven GitHub Release workflow.

[Unreleased]: https://github.com/vaproh/castle-solver/compare/v0.1.1...HEAD
[0.1.1]: https://github.com/vaproh/castle-solver/releases/tag/v0.1.1
[0.1.0]: https://github.com/vaproh/castle-solver/releases/tag/v0.1.0
