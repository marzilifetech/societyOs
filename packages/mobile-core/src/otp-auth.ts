/**
 * Phone-number and OTP sign-in helpers shared by resident-app and staff-app.
 *
 * Only the logic is shared. The words a person reads stay in each app's
 * `src/lib/api.ts` (RULEBOOK §6.3), because a resident and a guard are told
 * different things — this file decides WHAT went wrong, the app decides how to
 * say it.
 */

/** Unicode ranges of 0–9 in the Indian (and Arabic-script) numeral systems. */
const NUMERAL_RANGES: readonly (readonly [number, number])[] = [
  [0x0660, 0x0669], // Arabic-Indic
  [0x06f0, 0x06f9], // Extended Arabic-Indic (Persian, Urdu)
  [0x0966, 0x096f], // Devanagari (Hindi, Marathi)
  [0x09e6, 0x09ef], // Bengali
  [0x0a66, 0x0a6f], // Gurmukhi
  [0x0ae6, 0x0aef], // Gujarati
  [0x0b66, 0x0b6f], // Odia
  [0x0be6, 0x0bef], // Tamil
  [0x0c66, 0x0c6f], // Telugu
  [0x0ce6, 0x0cef], // Kannada
  [0x0d66, 0x0d6f], // Malayalam
];

/**
 * The ASCII digits in `input`, everything else dropped.
 *
 * A phone set to a regional keyboard types ९८७६ rather than 9876; the server
 * accepts only 0–9, so those used to fail validation with no visible reason.
 */
export function toAsciiDigits(input: string): string {
  let out = '';
  for (const ch of input) {
    const code = ch.codePointAt(0) ?? 0;
    const range = NUMERAL_RANGES.find(([start, end]) => code >= start && code <= end);
    if (range) out += String.fromCharCode(0x30 + (code - range[0]));
    else if (ch >= '0' && ch <= '9') out += ch;
  }
  return out;
}

/**
 * An Indian mobile number for reading back: `+919876543210` → `+91 98765 43210`,
 * and bare digits as they are typed: `9876543` → `98765 43`.
 */
export function formatIndianMobile(raw: string | null | undefined): string {
  if (!raw) return '';
  const digits = toAsciiDigits(raw);
  const local = digits.length > 10 ? digits.slice(-10) : digits;
  const country = digits.length > 10 ? digits.slice(0, digits.length - 10) : '';
  const spaced = local.length > 5 ? `${local.slice(0, 5)} ${local.slice(5)}` : local;
  return country ? `+${country} ${spaced}` : spaced;
}

/** What went wrong with sending or checking a one-time code. */
export type OtpErrorKind =
  | 'wrong_code'
  | 'expired'
  | 'locked'
  | 'rate_limited'
  | 'not_registered'
  | 'blocked'
  | 'network'
  | 'server'
  | 'unknown';

export type OtpErrorInfo = {
  kind: OtpErrorKind;
  /** Seconds until trying again can work, when the server says. */
  retryAfterSeconds?: number;
};

type ClientError = {
  status?: unknown;
  code?: unknown;
  message?: unknown;
  body?: { error?: { retryAfter?: unknown } };
};

/**
 * Classify an error thrown by `/auth/send-otp` or `/auth/verify-otp`.
 *
 * Keys on the server's error code, never its message: for a wrong code the
 * message is Nest's default "Unauthorized Exception", which is what residents
 * were shown. Never throws.
 */
export function classifyOtpError(err: unknown): OtpErrorInfo {
  if (!err || typeof err !== 'object') return { kind: 'unknown' };
  const e = err as ClientError;
  const status = typeof e.status === 'number' ? e.status : undefined;
  const code = typeof e.code === 'string' ? e.code : undefined;
  const retryAfter = e.body?.error?.retryAfter;
  const withWait = (kind: OtpErrorKind): OtpErrorInfo =>
    typeof retryAfter === 'number' && retryAfter > 0
      ? { kind, retryAfterSeconds: retryAfter }
      : { kind };

  switch (code) {
    case 'INVALID_OTP':
      return { kind: 'wrong_code' };
    case 'OTP_EXPIRED':
      return { kind: 'expired' };
    case 'OTP_LOCKED':
      return withWait('locked');
    case 'OTP_RATE_LIMITED':
    case 'RATE_LIMITED':
      return withWait('rate_limited');
    case 'NOT_REGISTERED':
      return { kind: 'not_registered' };
    case 'ACCOUNT_SUSPENDED':
    case 'USER_REVOKED':
      return { kind: 'blocked' };
    default:
      break;
  }

  if (status === 410) return { kind: 'expired' };
  if (status === 429) return withWait('rate_limited');
  if (status !== undefined && status >= 500) return { kind: 'server' };
  // No status at all: the request never got an answer — fetch's "Network
  // request failed", the api-client's "Could not reach the server…", or an
  // app's own timeout ("…taking longer than expected. Please check your
  // connection…").
  if (status === undefined) {
    const message = typeof e.message === 'string' ? e.message.toLowerCase() : '';
    if (/network|reach the server|connection|timed out|taking longer/.test(message)) {
      return { kind: 'network' };
    }
  }
  return { kind: 'unknown' };
}
