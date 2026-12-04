import { classifyOtpError, formatIndianMobile, toAsciiDigits } from '../otp-auth';

/** The shape `@societyos/api-client` throws for a non-2xx response. */
function apiError(status: number, code?: string, extra: Record<string, unknown> = {}) {
  const e = new Error('Unauthorized Exception') as Error & {
    status: number;
    code?: string;
    body?: unknown;
  };
  e.status = status;
  if (code) e.code = code;
  e.body = { error: { code, message: e.message, ...extra } };
  return e;
}

describe('toAsciiDigits', () => {
  it('keeps ASCII digits and drops everything else', () => {
    expect(toAsciiDigits('98765 43210')).toBe('9876543210');
    expect(toAsciiDigits('+91-98765')).toBe('9198765');
  });

  it('reads digits typed on a regional keyboard', () => {
    // Devanagari ९८७६, Bengali ৫, Tamil ௪
    expect(toAsciiDigits('९८७६৫௪')).toBe('987654');
  });
});

describe('formatIndianMobile', () => {
  it('formats an E.164 number for reading back to the user', () => {
    expect(formatIndianMobile('+919876543210')).toBe('+91 98765 43210');
  });

  it('formats bare digits as they are typed', () => {
    expect(formatIndianMobile('98765')).toBe('98765');
    expect(formatIndianMobile('9876543')).toBe('98765 43');
    expect(formatIndianMobile('9876543210')).toBe('98765 43210');
  });

  it('is empty for nothing', () => {
    expect(formatIndianMobile(undefined)).toBe('');
  });
});

describe('classifyOtpError', () => {
  it('reads a wrong code, whatever message the server attached', () => {
    // The server's message for this is "Unauthorized Exception" — which is
    // exactly what residents were being shown.
    expect(classifyOtpError(apiError(401, 'INVALID_OTP'))).toEqual({ kind: 'wrong_code' });
  });

  it('reads an expired code', () => {
    expect(classifyOtpError(apiError(410, 'OTP_EXPIRED'))).toEqual({ kind: 'expired' });
    expect(classifyOtpError(apiError(410))).toEqual({ kind: 'expired' });
  });

  it('reads a lockout, with the wait when the server sends one', () => {
    expect(classifyOtpError(apiError(403, 'OTP_LOCKED', { retryAfter: 900 }))).toEqual({
      kind: 'locked',
      retryAfterSeconds: 900,
    });
    expect(classifyOtpError(apiError(403, 'OTP_LOCKED'))).toEqual({ kind: 'locked' });
  });

  it('reads too many requests, from the OTP limiter or the global throttle', () => {
    expect(classifyOtpError(apiError(429, 'OTP_RATE_LIMITED'))).toEqual({ kind: 'rate_limited' });
    expect(classifyOtpError(apiError(429, 'RATE_LIMITED', { retryAfter: 60 }))).toEqual({
      kind: 'rate_limited',
      retryAfterSeconds: 60,
    });
  });

  it('reads an account that may not sign in', () => {
    expect(classifyOtpError(apiError(401, 'NOT_REGISTERED'))).toEqual({ kind: 'not_registered' });
    expect(classifyOtpError(apiError(403, 'ACCOUNT_SUSPENDED'))).toEqual({ kind: 'blocked' });
    expect(classifyOtpError(apiError(401, 'USER_REVOKED'))).toEqual({ kind: 'blocked' });
  });

  it('reads a request that never reached the server as a connection problem', () => {
    expect(classifyOtpError(new Error('Network request failed'))).toEqual({ kind: 'network' });
    expect(
      classifyOtpError(new Error('Could not reach the server. Please check your connection.')),
    ).toEqual({
      kind: 'network',
    });
    expect(
      classifyOtpError(
        new Error(
          'The request is taking longer than expected. Please check your connection and try again.',
        ),
      ),
    ).toEqual({ kind: 'network' });
  });

  it('reads a server failure as such', () => {
    expect(classifyOtpError(apiError(503, 'MARZI_AUTH_UNREACHABLE'))).toEqual({ kind: 'server' });
  });

  it('never throws on something that is not an error', () => {
    expect(classifyOtpError(undefined)).toEqual({ kind: 'unknown' });
    expect(classifyOtpError('boom')).toEqual({ kind: 'unknown' });
  });
});
