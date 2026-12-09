import { chromium, type BrowserContext, type Page } from 'playwright';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { classify, messageFor } from './classify.js';
import { STATUS, type BrowserOptions, type LoginResult } from './types.js';

const LOGIN_URL = 'https://x.com/i/flow/login';

/** Chrome binary for the current platform. */
export function defaultChromePath(): string {
  if (process.env.CHROME_PATH) {
    return process.env.CHROME_PATH;
  }
  switch (process.platform) {
    case 'darwin':
      return '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    case 'win32':
      return 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
    default:
      return '/usr/bin/google-chrome-stable';
  }
}

/** Read the Chrome major so the UA and the binary's client hints agree. */
export function chromeMajor(path: string): string {
  try {
    const out = execFileSync(path, ['--version'], { encoding: 'utf8', timeout: 5000 });
    return /(\d+)\./.exec(out)?.[1] ?? '157';
  } catch {
    return '157';
  }
}

/** UA matching the platform and the installed Chrome. */
export function userAgentFor(major: string): string {
  const osPart =
    process.platform === 'darwin'
      ? 'Macintosh; Intel Mac OS X 10_15_7'
      : process.platform === 'win32'
        ? 'Windows NT 10.0; Win64; x64'
        : 'X11; Linux x86_64';
  return `Mozilla/5.0 (${osPart}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`;
}

/** Turn an http(s) proxy URL into Playwright's proxy shape. */
export function parseProxy(url: string): {
  server: string;
  username?: string;
  password?: string;
} {
  const normalized = url.includes('://') ? url : `http://${url}`;
  const parsed = new URL(normalized);
  const proxy: { server: string; username?: string; password?: string } = {
    server: `${parsed.protocol}//${parsed.host}`,
  };
  if (parsed.username) {
    proxy.username = decodeURIComponent(parsed.username);
    proxy.password = decodeURIComponent(parsed.password);
  }
  return proxy;
}

/**
 * Drive one account through X's Castle-gated login in an invisible Chrome.
 *
 * A retry is deliberate: X occasionally serves a login dialog whose input is
 * inert for that whole page load. A fresh profile usually gets the normal
 * page. The retry only happens after an ERROR, never after a real outcome.
 */
export async function loginWithBrowser(
  login: string,
  password: string,
  opts: BrowserOptions,
): Promise<LoginResult> {
  const started = Date.now();
  if (!login.trim()) {
    return fail('login is empty', started);
  }
  if (!password) {
    return fail('password is empty', started);
  }

  let last: LoginResult | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await attemptLogin(login, password, opts);
    result.elapsedMs = Date.now() - started;
    if (result.status !== STATUS.ERROR) {
      return result;
    }
    last = result;
  }
  return last ?? fail('login failed', started);
}

async function attemptLogin(
  login: string,
  password: string,
  opts: BrowserOptions,
): Promise<LoginResult> {
  const started = Date.now();
  const chromePath = opts.chromePath || defaultChromePath();
  const mac = process.platform === 'darwin';
  const linux = process.platform === 'linux';
  const args = [
    '--disable-blink-features=AutomationControlled',
    mac ? '--window-size=1200,880' : '--window-size=1280,800',
  ];
  if (linux) {
    args.push('--use-gl=angle', '--use-angle=swiftshader');
  }
  if (process.env.CASTLE_SOLVER_NO_SANDBOX === '1') {
    args.push('--no-sandbox');
  }

  const profile = await mkdtemp(join(tmpdir(), 'castle-solver-'));
  let context: BrowserContext | undefined;
  try {
    context = await chromium.launchPersistentContext(profile, {
      headless: opts.headless,
      channel: 'chrome',
      ...(existsSync(chromePath) ? { executablePath: chromePath } : {}),
      userAgent: userAgentFor(chromeMajor(chromePath)),
      viewport: { width: mac ? 1200 : 1280, height: mac ? 816 : 720 },
      screen: { width: mac ? 1728 : 1920, height: mac ? 1117 : 1080 },
      deviceScaleFactor: mac ? 2 : 1,
      locale: 'en-US',
      args,
      ignoreDefaultArgs: ['--enable-automation'],
      ...(opts.proxy ? { proxy: parseProxy(opts.proxy) } : {}),
    });
    const page = context.pages()[0] ?? (await context.newPage());
    page.setDefaultTimeout(opts.timeoutMs ?? 60_000);

    await page.goto(LOGIN_URL, {
      waitUntil: 'domcontentloaded',
      timeout: opts.timeoutMs ?? 60_000,
    });
    await page.waitForTimeout(4000);
    await dismissConsent(page);

    await fillUsername(page, login);
    await page
      .getByRole('button', { name: /^continue$/i })
      .first()
      .click({ timeout: 15_000 });
    await page.waitForTimeout(4000);

    const passwordField = page.locator('input[name="password"]').first();
    if ((await passwordField.count()) > 0) {
      try {
        await passwordField.fill(password, { timeout: 20_000 });
      } catch {
        await fillVisiblePassword(page, password);
      }
      await page.keyboard.press('Enter');
      await page.waitForTimeout(10_000);
    } else {
      await fillVisiblePassword(page, password);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(10_000);
    }

    const body = await page
      .locator('body')
      .innerText()
      .catch(() => '');
    const cookies = await context.cookies('https://x.com');
    const jar = Object.fromEntries(cookies.map((c) => [c.name, c.value]));
    const status = classify(body, jar);
    return {
      status,
      authToken: jar.auth_token,
      ct0: jar.ct0,
      twid: jar.twid,
      message: messageFor(status),
      snippet: snippet(body),
      elapsedMs: Date.now() - started,
    };
  } catch (error) {
    return fail(`browser: ${error instanceof Error ? error.message : String(error)}`, started);
  } finally {
    if (context) {
      await context.close().catch(() => {});
    }
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  }
}

async function fillUsername(page: Page, login: string): Promise<void> {
  const input = page.locator('input[name="username_or_email"]').first();
  if ((await input.count()) > 0) {
    await input.fill(login, { timeout: 15_000 });
    return;
  }
  await page
    .getByRole('textbox', { name: /email or username/i })
    .first()
    .fill(login, { timeout: 15_000 });
}

async function fillVisiblePassword(page: Page, password: string): Promise<void> {
  const visible = page.locator('input[type="password"]:visible').first();
  if ((await visible.count()) === 0) {
    throw new Error('password field not found');
  }
  await visible.fill(password, { timeout: 20_000 });
}

async function dismissConsent(page: Page): Promise<void> {
  for (const name of [/accept all cookies/i, /accept all/i]) {
    const button = page.getByRole('button', { name });
    if ((await button.count()) > 0) {
      await button
        .first()
        .click({ timeout: 2000 })
        .catch(() => {});
      await page.waitForTimeout(1000);
      return;
    }
  }
}

function fail(message: string, started: number): LoginResult {
  return {
    status: STATUS.ERROR,
    message,
    snippet: '',
    elapsedMs: Date.now() - started,
  };
}

function snippet(body: string): string {
  return body.replace(/\s+/g, ' ').trim().slice(0, 180);
}
