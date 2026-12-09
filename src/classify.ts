import { STATUS, type Status } from './types.js';

/** Map page text and cookies to a stable status. */
export function classify(body: string, cookies: Record<string, string>): Status {
  if (cookies.auth_token) {
    return STATUS.OK;
  }
  const b = body.toLowerCase();
  if (containsAny(b, 'security code', 'verification code', 'enter the code')) {
    return STATUS.CODE_REQUIRED;
  }
  if (containsAny(b, 'password you entered is incorrect', 'incorrect password', 'wrong password')) {
    return STATUS.BAD_PASSWORD;
  }
  if (
    containsAny(
      b,
      "couldn't find an active",
      'could not find your account',
      'doesn’t exist',
      "doesn't exist",
    )
  ) {
    return STATUS.NOT_FOUND;
  }
  if (containsAny(b, 'temporarily limited', 'temporarily restricted')) {
    return STATUS.LIMITED;
  }
  if (containsAny(b, 'suspended', 'locked')) {
    return STATUS.SUSPENDED;
  }
  if (containsAny(b, 'rate limit', 'too many')) {
    return STATUS.RATE_LIMITED;
  }
  return STATUS.UNKNOWN;
}

/** Human-readable detail for a status. Never includes tokens or passwords. */
export function messageFor(status: Status): string {
  switch (status) {
    case STATUS.OK:
      return 'session captured';
    case STATUS.CODE_REQUIRED:
      return 'password accepted; X requires a security code';
    case STATUS.BAD_PASSWORD:
      return 'password rejected';
    case STATUS.NOT_FOUND:
      return 'no active account for that login';
    case STATUS.LIMITED:
      return 'Castle/device refusal; change the client or IP';
    case STATUS.SUSPENDED:
      return 'account suspended or locked';
    case STATUS.RATE_LIMITED:
      return 'rate limited';
    case STATUS.ERROR:
      return 'browser or navigation error';
    default:
      return 'unrecognized page';
  }
}

function containsAny(haystack: string, ...needles: string[]): boolean {
  return needles.some((needle) => haystack.includes(needle));
}
