import { ApiClient } from '../client';

/**
 * `refreshSession()` — refresh now, as a 401 would, without waiting for one.
 *
 * The backend re-parks server-side state on every refresh (the resident's
 * Marzi session, which Marzi bookings act through). When the server says that
 * state is missing, the app refreshes and retries once instead of making the
 * resident sign out and in.
 *
 * What would make these fail: a second refresh racing one already running
 * (Marzi rotates refresh tokens — two refreshes can end the session); a
 * failed network round-trip wiping the session; a refused refresh leaving the
 * app signed in with no tokens.
 */
function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('refreshSession', () => {
  let setTokens: jest.Mock;
  let onUnauthorized: jest.Mock;
  let originalFetch: typeof fetch;

  beforeEach(() => {
    originalFetch = global.fetch;
    setTokens = jest.fn().mockResolvedValue(undefined);
    onUnauthorized = jest.fn();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.useRealTimers();
  });

  function makeClient(fetchImpl: jest.Mock) {
    global.fetch = fetchImpl as unknown as typeof fetch;
    return new ApiClient({
      baseUrl: 'https://api.test',
      getToken: () => 'access-1',
      getRefreshToken: () => 'refresh-1',
      setTokens,
      onUnauthorized,
    });
  }

  it('refreshes now and stores the new pair', async () => {
    const fetchImpl = jest.fn(async () =>
      jsonResponse(200, { data: { accessToken: 'access-2', refreshToken: 'refresh-2' } }),
    );
    const client = makeClient(fetchImpl);

    await expect(client.refreshSession()).resolves.toBe(true);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect((fetchImpl.mock.calls[0] as unknown[])[0]).toBe('https://api.test/auth/refresh');
    expect(setTokens).toHaveBeenCalledWith({ accessToken: 'access-2', refreshToken: 'refresh-2' });
  });

  it('joins a refresh already running instead of starting a second', async () => {
    const fetchImpl = jest.fn(async () =>
      jsonResponse(200, { data: { accessToken: 'access-2', refreshToken: 'refresh-2' } }),
    );
    const client = makeClient(fetchImpl);

    const results = await Promise.all([client.refreshSession(), client.refreshSession()]);

    expect(results).toEqual([true, true]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('a refused refresh ends the session, as a 401 would', async () => {
    const client = makeClient(
      jest.fn(async () => jsonResponse(401, { error: { code: 'REFRESH_REVOKED' } })),
    );

    await expect(client.refreshSession()).resolves.toBe(false);

    expect(setTokens).toHaveBeenCalledWith(null);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('an unreachable server keeps the session', async () => {
    jest.useFakeTimers();
    const client = makeClient(
      jest.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );

    const pending = client.refreshSession();
    await jest.runAllTimersAsync();

    await expect(pending).resolves.toBe(false);
    expect(setTokens).not.toHaveBeenCalled();
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});
