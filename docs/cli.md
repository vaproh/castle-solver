# CLI reference

```text
castle-solver <command> [options]
```

| Command  | Purpose                  |
| -------- | ------------------------ |
| `serve`  | Run the gRPC service     |
| `login`  | Log in a CSV of accounts |
| `health` | Check a running service  |

Run `castle-solver <command> --help` for the full flag list.

## `login`

```bash
node dist/cli.js login --local --in pairs.csv --limit 10 --out data
```

| Flag                 | Default                                                                  | Meaning                                     |
| -------------------- | ------------------------------------------------------------------------ | ------------------------------------------- |
| `--in FILE`          | required                                                                 | CSV with `login` and `password` columns     |
| `--local`            | off                                                                      | Run Chrome in this process                  |
| `--addr ADDRESS`     | `localhost:50051`                                                        | gRPC service address                        |
| `--out DIR`          | `data`                                                                   | Output directory                            |
| `--limit N`          | `10`                                                                     | At most N pairs; `0` = all                  |
| `--skip FILE`        | none                                                                     | Previous results CSV/JSON to avoid retrying |
| `--skip-status LIST` | `OK,CODE_REQUIRED,BAD_PASSWORD,NOT_FOUND,SUSPENDED,LIMITED,RATE_LIMITED` | Statuses to skip                            |
| `--delay MS`         | `5000`                                                                   | Pause between accounts                      |
| `--timeout SECONDS`  | `120`                                                                    | Per-login timeout                           |
| `--chrome PATH`      | `CHROME_PATH` or platform Chrome                                         | Browser binary                              |
| `--proxy URL`        | none                                                                     | HTTP proxy                                  |
| `--no-headless`      | off                                                                      | Visible Chrome                              |
| `--dry-run`          | off                                                                      | Parse and print the selection               |

Without `--local`, the CLI connects to the gRPC service and sends every pair through it. With `--local`, Chrome runs in the CLI process.

### Input

```csv
login,password
your_handle,your_password
```

The parser accepts a UTF-8 BOM, quoted fields, commas inside quotes, and either column order. Rows with an empty login or password are skipped.

### Dry run

```bash
node dist/cli.js login --local --in pairs.csv --skip data/results.csv --dry-run
# dry run: 3 of 25 pairs (skip: 5 logins, 5 filtered)
```

### Skip

```bash
node dist/cli.js login --local --in pairs.csv --skip data/results-2026-12-09.csv
```

`--skip` accepts the `results-*.csv` the tool writes, or a `cookies-*.json`. Only `ERROR` and `UNKNOWN` are retried by default. Pass `--skip-status` to change the set.

### Output

```text
data/cookies-<timestamp>.json
data/cookies-<timestamp>.txt
data/results-<timestamp>.csv
```

All mode `0600`. Only `OK` sessions appear in the cookie files.

### Exit behavior

`login` exits `0` when the batch ran, even if individual accounts failed; read `results-*.csv` for statuses. It exits `1` on a thrown error (bad CSV, missing file, uncaught browser failure).

## `serve`

```bash
node dist/cli.js serve --listen 0.0.0.0:50051 --workers 2
```

| Flag            | Default         | Meaning                       |
| --------------- | --------------- | ----------------------------- |
| `--listen`      | `0.0.0.0:50051` | Bind address                  |
| `--chrome`      | platform Chrome | Browser binary                |
| `--proxy`       | none            | Default proxy                 |
| `--timeout`     | `120`           | Per-login timeout in seconds  |
| `--workers`     | `2`             | Simultaneous Chrome instances |
| `--no-headless` | headless        | Visible Chrome                |

The server shuts down on `SIGINT`/`SIGTERM`.

## `health`

```bash
node dist/cli.js health --addr localhost:50051
# ok 0.1.0
```

## Environment

| Variable                   | Meaning                              |
| -------------------------- | ------------------------------------ |
| `CHROME_PATH`              | Default Chrome/Chromium binary       |
| `CASTLE_SOLVER_NO_SANDBOX` | `1` adds `--no-sandbox` (containers) |
