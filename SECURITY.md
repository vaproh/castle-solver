# Security policy

## Supported versions

The latest release on `main` receives security fixes. Older tags are not supported.

## Report a vulnerability

Please **do not** open a public issue for a vulnerability.

Use GitHub's private advisory flow:

<https://github.com/vaproh/castle-solver/security/advisories/new>

Include:

- the affected version and platform;
- the impact;
- a minimal reproduction;
- any relevant logs with **passwords, cookies and CUIDs removed**.

You should get an acknowledgement within a few days. This is a small project; please allow reasonable time before disclosure.

## Scope

In scope:

- cookie or credential exposure;
- command or injection paths in the CLI / gRPC service;
- a way to make the tool log passwords or tokens;
- gRPC input validation bypass;
- dependency vulnerabilities reachable through the public surface.

Out of scope:

- X's or Castle's own systems;
- the fact that 2FA is not solved;
- rate limiting or account bans;
- misuse of the tool against accounts you do not own.

## Handling secrets

The tool writes cookie files with mode `0600` and never prints passwords or tokens. If you find a path that leaks either, treat it as a security report.

## Legal

This project is for authorized testing only. Do not use it for credential stuffing, account takeover, spam or any activity that violates X's Terms of Service or applicable law.
