# Troubleshooting

## The page is blank

Usually the proxy. During development a Floppydata residential exit served a blank `x.com/i/flow/login` page in Chrome while direct worked. Try:

```bash
node dist/cli.js login --local --in pairs.csv --limit 1 --no-headless
```

If direct works, the proxy is the problem. Try another exit or a plain HTTP proxy.

## `element is inert`

X occasionally serves a dialog whose input is inert for that page load. The engine retries once with a fresh profile. If both attempts fail, the run reports `ERROR`; try again later or change the IP.

## `Chrome not found` / launch fails

Install Google Chrome and/or point at it:

```bash
CHROME_PATH=/usr/bin/google-chrome-stable node dist/cli.js login --local ...
```

Playwright is configured with `channel: 'chrome'`, so **bundled Chromium is not enough**. On macOS the default is `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`; on Windows `C:\Program Files\Google\Chrome\Application\chrome.exe`.

## Chrome fails inside Docker

Add `--no-sandbox`:

```bash
docker run --rm -e CASTLE_SOLVER_NO_SANDBOX=1 -p 50051:50051 castle-solver
```

## `LIMITED`

Castle/device refusal: the client, IP or session looked wrong. The batch stops. Lower the rate, change the IP, or try a visible window to confirm the page renders correctly.

## `CODE_REQUIRED`

The password was accepted and X sent an email/SMS code. This tool does not read inboxes. Rerun with `--skip <results.csv>` so those accounts are not retried.

## `BAD_PASSWORD` on an account you know is right

Check the CSV column order and quoting. The parser accepts any order of `login`/`password`, but the header must contain both. A password containing a comma or quote must be quoted.

## `NOT_FOUND`

X says there is no active account for that handle or email. Check the identifier, or use the email form if the handle is new.

## `UNKNOWN`

The page did not match a known outcome. Open it with `--no-headless` and look. If X changed the login flow, the status mapping in `src/classify.ts` needs a new branch and a test.

## `RATE_LIMITED`

Too many attempts from the account or the IP. Wait, reduce the batch, or change the IP. Do not hammer `begin_login`.

## The service is unreachable

```bash
node dist/cli.js health --addr localhost:50051
```

If it fails, the `serve` process is not running or is bound to another port. Use `--addr` consistently on both sides.

## Logs

The service prints only its bind line. Batch progress goes to stderr, one line per account:

```text
3/10 your_handle => CODE_REQUIRED :: password accepted; X requires a security code
```

No passwords or tokens are printed.

## Still stuck?

Open an issue with the status, the message, the redacted snippet (never a password or cookie), the Chrome version and whether the proxy was in use. See [`SECURITY.md`](../SECURITY.md) for reporting sensitive problems privately.
