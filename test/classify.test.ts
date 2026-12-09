import { describe, expect, it } from 'vitest';
import { classify, messageFor } from '../src/classify.js';
import { STATUS } from '../src/types.js';

describe('classify', () => {
  it('returns OK when auth_token is present', () => {
    expect(classify('anything', { auth_token: 'a' })).toBe(STATUS.OK);
  });

  it.each([
    ['We sent you a security code', STATUS.CODE_REQUIRED],
    ['The password you entered is incorrect.', STATUS.BAD_PASSWORD],
    ["We couldn't find an active X account with that username.", STATUS.NOT_FOUND],
    ['We’ve temporarily limited your login.', STATUS.LIMITED],
    ['This account is suspended.', STATUS.SUSPENDED],
    ['Too many attempts. Try again later.', STATUS.RATE_LIMITED],
    ['Something new happened.', STATUS.UNKNOWN],
  ])('maps %q to %s', (body, want) => {
    expect(classify(body, {})).toBe(want);
  });
});

describe('messageFor', () => {
  it('never returns an empty message', () => {
    for (const status of Object.values(STATUS)) {
      expect(messageFor(status)).not.toBe('');
    }
  });
});
