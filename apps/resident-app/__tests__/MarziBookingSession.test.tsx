/**
 * Booking a free Marzi event through the REAL API client, over a stubbed
 * network — the path a resident's tap actually takes: the screen, the
 * resident api wrapper, ApiClient, and the backend's own error envelopes.
 *
 * The backend books with the resident's Marzi session, parked for 24 h and
 * re-parked on every session refresh. When it has lapsed the backend answers
 * 503 MARZI_SESSION_UNAVAILABLE; the app refreshes the session once and
 * retries. When no refresh can ever restore it (the App Review number) the
 * backend answers 409 BOOK_ON_WEBSITE, and the app offers the Marzi website.
 *
 * What would make these fail: ApiClient dropping a 5xx's code again (the
 * retry silently never ran); a second refresh or retry loop; the retry sent
 * with the old token; a resident who cannot book here left with no way on.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';

jest.unmock('@tanstack/react-query');

const mockOpenWebPage = jest.fn();
jest.mock('../src/lib/links', () => ({
  openWebPage: (...args: unknown[]) => mockOpenWebPage(...args),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ id: 'e1' }),
  useSegments: () => [],
}));

import MarziEventDetailScreen from '../app/marzi-events/[id]';
import { setApiTokens } from '../src/lib/api';

const BOOKING_URL =
  'https://marzi.life/events/e1/register?utm_source=one_community_app&utm_medium=app';

const freeEvent = {
  id: 'e1',
  title: 'Morning Walk & Chai',
  tagline: null,
  imageUrl: null,
  startsAt: '2026-12-20T03:30:00.000Z',
  city: 'Bangalore',
  venue: 'Cubbon Park',
  priceRupees: 0,
  free: true,
  tiered: false,
  seatsLeft: 20,
  soldOut: false,
  booked: false,
  badge: null,
  eyebrow: null,
  bookingUrl: BOOKING_URL,
  about: null,
  endsAt: null,
  address: null,
  mapsUrl: null,
  bookingRef: null,
};

type Reply = { status: number; body: unknown };
const json = ({ status, body }: Reply) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
const envelope = (data: unknown) => ({ data, meta: { requestId: 't' }, error: null });
const failure = (code: string, details?: unknown) => ({
  data: null,
  meta: { requestId: 't' },
  error: { code, message: 'The server’s own words', ...(details ? { details } : {}) },
});

/** A fake network: each path answers from its queue, recording every call. */
function network(routes: Record<string, Reply[]>) {
  const calls: Array<{ path: string; method: string; auth: string | null }> = [];
  const fetchImpl = jest.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname.replace(/^.*\/v1/, '');
    const method = init?.method ?? 'GET';
    const headers = new Headers(init?.headers);
    calls.push({ path, method, auth: headers.get('Authorization') });
    const queue = routes[`${method} ${path}`];
    if (!queue || queue.length === 0) throw new Error(`unexpected ${method} ${path}`);
    return json(queue.length > 1 ? queue.shift()! : queue[0]);
  });
  global.fetch = fetchImpl as unknown as typeof fetch;
  return calls;
}

function renderScreen(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const originalFetch = global.fetch;
beforeAll(() => {
  jest.useFakeTimers({ now: new Date('2026-12-04T10:00:00.000Z'), advanceTimers: true });
});
afterAll(() => {
  jest.useRealTimers();
  global.fetch = originalFetch;
});
beforeEach(() => {
  setApiTokens('access-1', 'refresh-1');
  mockOpenWebPage.mockReset().mockResolvedValue(undefined);
});

it('a lapsed Marzi session is reconnected once, quietly, and the seat is booked', async () => {
  const calls = network({
    'GET /marzi-events/e1': [{ status: 200, body: envelope(freeEvent) }],
    'POST /marzi-events/e1/bookings': [
      { status: 503, body: failure('MARZI_SESSION_UNAVAILABLE') },
      { status: 201, body: envelope({ bookingRef: 'SCM-2026-1220-0007', status: 'CONFIRMED' }) },
    ],
    'POST /auth/refresh': [
      { status: 200, body: envelope({ accessToken: 'access-2', refreshToken: 'refresh-2' }) },
    ],
  });
  renderScreen(<MarziEventDetailScreen />);

  fireEvent.press(await screen.findByText('Book my seat'));
  fireEvent.press(await screen.findByText('Yes, book my seat'));

  expect(await screen.findByText('Booking confirmed')).toBeTruthy();
  expect(screen.getByText('SCM-2026-1220-0007')).toBeTruthy();

  const bookings = calls.filter((c) => c.path === '/marzi-events/e1/bookings');
  expect(bookings).toHaveLength(2);
  expect(calls.filter((c) => c.path === '/auth/refresh')).toHaveLength(1);
  // The retry carries the renewed session.
  expect(bookings[1].auth).toBe('Bearer access-2');
});

it('a resident who cannot book here is offered the Marzi website, not "try again"', async () => {
  network({
    'GET /marzi-events/e1': [{ status: 200, body: envelope(freeEvent) }],
    'POST /marzi-events/e1/bookings': [
      { status: 409, body: failure('BOOK_ON_WEBSITE', { bookingUrl: BOOKING_URL }) },
    ],
  });
  renderScreen(<MarziEventDetailScreen />);

  fireEvent.press(await screen.findByText('Book my seat'));
  fireEvent.press(await screen.findByText('Yes, book my seat'));

  expect(await screen.findByText('Please book this event on the Marzi website.')).toBeTruthy();
  fireEvent.press(screen.getByText('Book on Marzi website'));
  expect(mockOpenWebPage).toHaveBeenCalledWith(BOOKING_URL);
});

it('if the reconnect cannot help, says so and offers the website — one retry, no loop', async () => {
  const calls = network({
    'GET /marzi-events/e1': [{ status: 200, body: envelope(freeEvent) }],
    'POST /marzi-events/e1/bookings': [{ status: 503, body: failure('MARZI_SESSION_UNAVAILABLE') }],
    'POST /auth/refresh': [
      { status: 200, body: envelope({ accessToken: 'access-2', refreshToken: 'refresh-2' }) },
    ],
  });
  renderScreen(<MarziEventDetailScreen />);

  fireEvent.press(await screen.findByText('Book my seat'));
  fireEvent.press(await screen.findByText('Yes, book my seat'));

  expect(
    await screen.findByText(
      "We couldn't reach your Marzi account just now. You can book on the Marzi website instead.",
    ),
  ).toBeTruthy();
  expect(screen.getByText('Book on Marzi website')).toBeTruthy();
  expect(calls.filter((c) => c.path === '/marzi-events/e1/bookings')).toHaveLength(2);
  expect(calls.filter((c) => c.path === '/auth/refresh')).toHaveLength(1);
});

/**
 * A paid event is booked and paid for on marzi.life. The app asks the backend
 * for a one-time link that signs the resident in there, on the event's
 * register page, so they do not type their number and an OTP a second time.
 * Any failure falls back to the plain register page: they can still book.
 */
describe('paid events open the Marzi website already signed in', () => {
  const SIGNED = 'https://marzi.life/login/whatsapp#code=one-time';
  const paidEvent = { ...freeEvent, free: false, priceRupees: 499 };

  it('paid Book mints a signed link and opens it', async () => {
    const calls = network({
      'GET /marzi-events/e1': [{ status: 200, body: envelope(paidEvent) }],
      'POST /marzi-events/e1/booking-link': [
        { status: 201, body: envelope({ url: SIGNED, expiresAt: '2026-12-04T10:10:00Z' }) },
      ],
    });
    renderScreen(<MarziEventDetailScreen />);

    fireEvent.press(await screen.findByText('Book on Marzi website'));

    await waitFor(() => expect(mockOpenWebPage).toHaveBeenCalledWith(SIGNED));
    expect(mockOpenWebPage).toHaveBeenCalledTimes(1);
    expect(calls.filter((c) => c.path === '/marzi-events/e1/booking-link')).toHaveLength(1);
  });

  it.each([
    ['the link is unavailable', 503, 'BOOKING_LINK_UNAVAILABLE'],
    ['the resident is refused a link', 403, 'BOOKING_LINK_REFUSED'],
    ['too many links', 429, 'TOO_MANY_LINKS'],
  ])('if minting fails (%s), it opens the plain booking page', async (_label, status, code) => {
    network({
      'GET /marzi-events/e1': [{ status: 200, body: envelope(paidEvent) }],
      'POST /marzi-events/e1/booking-link': [{ status, body: failure(code) }],
    });
    renderScreen(<MarziEventDetailScreen />);

    fireEvent.press(await screen.findByText('Book on Marzi website'));

    await waitFor(() => expect(mockOpenWebPage).toHaveBeenCalledWith(BOOKING_URL));
    expect(mockOpenWebPage).toHaveBeenCalledTimes(1);
    // A fallback is not an error: nothing to dismiss.
    expect(screen.queryByText('Something went wrong. Please try again.')).toBeNull();
  });

  it('a double tap mints once', async () => {
    const calls = network({
      'GET /marzi-events/e1': [{ status: 200, body: envelope(paidEvent) }],
      'POST /marzi-events/e1/booking-link': [
        { status: 201, body: envelope({ url: SIGNED, expiresAt: null }) },
      ],
    });
    renderScreen(<MarziEventDetailScreen />);

    const button = await screen.findByText('Book on Marzi website');
    fireEvent.press(button);
    fireEvent.press(button);

    await waitFor(() => expect(mockOpenWebPage).toHaveBeenCalledWith(SIGNED));
    expect(calls.filter((c) => c.path === '/marzi-events/e1/booking-link')).toHaveLength(1);
    expect(mockOpenWebPage).toHaveBeenCalledTimes(1);
  });

  it('a free event books in-app without minting', async () => {
    const calls = network({
      'GET /marzi-events/e1': [{ status: 200, body: envelope(freeEvent) }],
      'POST /marzi-events/e1/bookings': [
        { status: 201, body: envelope({ bookingRef: 'SCM-1', status: 'CONFIRMED' }) },
      ],
    });
    renderScreen(<MarziEventDetailScreen />);

    fireEvent.press(await screen.findByText('Book my seat'));
    fireEvent.press(await screen.findByText('Yes, book my seat'));

    expect(await screen.findByText('Booking confirmed')).toBeTruthy();
    expect(calls.some((c) => c.path.endsWith('/booking-link'))).toBe(false);
    expect(mockOpenWebPage).not.toHaveBeenCalled();
  });

  it('shows the already-signed-in caption on paid events', async () => {
    network({ 'GET /marzi-events/e1': [{ status: 200, body: envelope(paidEvent) }] });
    renderScreen(<MarziEventDetailScreen />);

    expect(
      await screen.findByText(
        "You'll pay securely on the Marzi website. You're already signed in.",
      ),
    ).toBeTruthy();
  });
});
