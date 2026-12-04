import { ApiClient } from '../client';

/**
 * A 5xx keeps its friendly message AND the server's error code.
 *
 * The backend's exception filter deliberately keeps `error.code` on a 5xx
 * (it only swaps the message). The client threw the code away, so a caller
 * could not act on a specific 5xx — the Marzi tab's "session missing, refresh
 * and retry" (503 MARZI_SESSION_UNAVAILABLE) could never run.
 *
 * What would make these fail: the code dropped again; the server's raw text
 * shown instead of the friendly message; a non-JSON 5xx (a proxy's HTML page)
 * throwing a parse error instead of the friendly one.
 */
function makeClient(response: Response) {
  global.fetch = jest.fn(async () => response) as unknown as typeof fetch;
  return new ApiClient({ baseUrl: 'https://api.test', getToken: () => 'access-1' });
}

describe('5xx errors', () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('carry the server code and body, with the friendly message', async () => {
    const body = {
      data: null,
      meta: { requestId: 'r1' },
      error: { code: 'MARZI_SESSION_UNAVAILABLE', message: 'Service is temporarily unavailable.' },
    };
    const client = makeClient(
      new Response(JSON.stringify(body), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const err = await client.post('/marzi-events/e1/bookings').catch((e: unknown) => e);

    expect(err).toMatchObject({
      message: 'Something went wrong. Please try again in a moment.',
      status: 503,
      code: 'MARZI_SESSION_UNAVAILABLE',
      body,
    });
  });

  it('a non-JSON 5xx still gives the friendly message, with no code', async () => {
    const client = makeClient(new Response('<html>Bad gateway</html>', { status: 502 }));

    const err = await client.get('/anything').catch((e: unknown) => e);

    expect(err).toMatchObject({
      message: 'Something went wrong. Please try again in a moment.',
      status: 502,
    });
    expect((err as { code?: unknown }).code).toBeUndefined();
  });
});
