import { describe, expect, it } from 'vitest';
import { loginWithBrowser } from '../src/browser.js';
import { STATUS } from '../src/types.js';

const enabled = process.env.CASTLE_SOLVER_INTEGRATION === '1';
const login = process.env.CASTLE_TEST_LOGIN;
const password = process.env.CASTLE_TEST_PASSWORD;

describe.skipIf(!enabled || !login || !password)('browser integration', () => {
  it('reaches a browser outcome (not ERROR)', async () => {
    const result = await loginWithBrowser(login!, password!, {
      headless: true,
      timeoutMs: 150_000,
    });
    console.log(`status=${result.status} message=${result.message} elapsed=${result.elapsedMs}ms`);
    expect(result.status).not.toBe(STATUS.ERROR);
  }, 180_000);
});
