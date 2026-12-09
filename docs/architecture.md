# Architecture

## The problem

X's login is protected by [Castle](https://castle.io). The page runs Castle's SDK, which collects device and behavioural signals and mints a client-side token. X sends the token, together with the request's IP, TLS fingerprint, headers and session history, to Castle's risk engine.

A token can be minted outside a browser, but it will not agree with the request around it. X then answers “We've temporarily limited your login.” The token is valid in isolation; the **session** is not.

The only reliable free path is the real one:

```text
real Chrome
  -> real page load (https://x.com/i/flow/login)
  -> real Castle SDK
  -> real token
  -> fill username / password
  -> capture auth_token, ct0, twid
```

## The flow

```mermaid
sequenceDiagram
  participant CLI
  participant Service as gRPC service
  participant Chrome
  participant X as x.com

  CLI->>Service: Login(login, password)
  Service->>Chrome: launch persistent profile
  Chrome->>X: GET /i/flow/login
  X-->>Chrome: page + Castle SDK
  Chrome->>Chrome: SDK mints $castle_token
  Chrome->>X: begin_login
  X-->>Chrome: password step
  Chrome->>X: password + fresh token
  X-->>Chrome: cookies or next action
  Chrome-->>Service: auth_token, ct0, twid, status
  Service-->>CLI: LoginResponse
  CLI->>CLI: cookies-*.json / .txt + results-*.csv
```

`src/browser.ts` owns the browser and the form. `src/classify.ts` maps the resulting page to a status. `src/run.ts` owns batch policy and output. `src/grpc.ts` owns the portable interface.

## Why headless works

Headless Chrome passes Castle **when it looks like the normal Chrome on that host**. The measured settings in `src/browser.ts`:

| Setting    | Value                                             | Why                                                       |
| ---------- | ------------------------------------------------- | --------------------------------------------------------- |
| Channel    | installed Google Chrome (`channel: 'chrome'`)     | Bundled Chromium has a different binary and client hints. |
| UA         | the installed Chrome's major version, host OS     | UA and client hints must agree.                           |
| Window     | 1280×800 (800×600 was refused)                    | Tiny windows are a headless signal.                       |
| Screen     | 1920×1080, DPR 1 (macOS: 1728×1117, DPR 2)        | Matches a normal desktop.                                 |
| GL         | `--use-gl=angle --use-angle=swiftshader` on Linux | A real GL stack; no “software rendering” blank canvas.    |
| Automation | no `--enable-automation`                          | Removes the automation banner and flag.                   |
| Locale     | `en-US`                                           | Consistent with the exit and headers.                     |
| Profile    | a fresh temporary persistent profile per attempt  | No state leaks between accounts.                          |

A visible window (`--no-headless`) is **not** required for Castle, but it is useful for debugging.

## Retry policy

X occasionally serves a login dialog whose input is **inert** for that whole page load. The measured symptom is Playwright waiting forever on `element is inert` while the page looks normal. A fresh profile usually gets the normal dialog.

So `loginWithBrowser` retries **once** after an `ERROR`. It never retries after `OK`, `CODE_REQUIRED`, `BAD_PASSWORD`, `NOT_FOUND`, `LIMITED`, `SUSPENDED` or `RATE_LIMITED`; those are real outcomes.

## Batch policy

`runBatch` is sequential:

- stops on `LIMITED` or `RATE_LIMITED` (the client/IP is refusing);
- records every attempt in `results-*.csv`;
- writes only `OK` sessions to `cookies-*.json` and `cookies-*.txt`;
- pauses `--delay` ms between accounts;
- writes all files with mode `0600`.

`--skip` reads a previous results file. The default skip set includes every terminal outcome except `ERROR` and `UNKNOWN`, so a rerun retries only transient failures.

## The gRPC service

The service is deliberately small:

```proto
service CastleSolver {
  rpc Login(LoginRequest) returns (LoginResponse);
  rpc Health(HealthRequest) returns (HealthResponse);
}
```

`LoginRequest.headed` shows the window; the service option `headless` is the default. A semaphore bounds simultaneous Chrome instances (`--workers`). Each request gets its own temporary profile, so concurrent logins do not share cookies.

The engine is injected in tests (`ServiceOptions.login`), so the gRPC layer is unit-testable without a browser.

## Limitations

- **2FA is not solved.** `CODE_REQUIRED` is terminal.
- **Proxy support is best-effort.** The method is supported, but the residential proxy used during development served a blank login page; direct worked.
- **Rate limits are real.** X throttles per account and per IP. Keep batches small, stop on `LIMITED`.
- **The page is not a stable API.** X can change the form or the Castle recipe. Status mapping should fail to `UNKNOWN`/`ERROR`, never to a false `OK`.
- **No email.** The cookies do not carry it; a downstream profile lookup may or may not expose it.

## Prior art

The project was informed by public Castle research and by `free-twitter-api`'s browser-login work. The implementation here is original TypeScript. The browser path, the headless corrections, the inert retry and the gRPC service are this repository's own code.
