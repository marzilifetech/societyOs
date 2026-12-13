/**
 * The Marzi tab: Marzi's own events (the ones on the Marzi website), listed
 * from our API — which reads them from Marzi as the resident — and booked as
 * the resident. A free event books here in one step; a paid one is booked and
 * paid for on the Marzi website. This app never takes a payment.
 *
 * These run against a real QueryClient, so the list, the booking mutation and
 * the refetches behave as they do in the app. (The session reconnect runs
 * through the real API client, over the wire, in MarziBookingSession.test.)
 *
 * What would make these fail: a paid event offered a one-tap booking; a free
 * event sent away to the website; the booking reference not shown after
 * booking; a booking made on the website not shown on return; a refusal
 * leaving a dead "Book my seat"; a failed refresh blanking the page; the city
 * chips not filtering.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';

jest.unmock('@tanstack/react-query');

const mockGet = jest.fn();
const mockPost = jest.fn();
const mockRefreshSession = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
    refreshSession: (...args: unknown[]) => mockRefreshSession(...args),
  },
}));

const mockOpenWebPage = jest.fn();
jest.mock('../src/lib/links', () => ({
  openWebPage: (...args: unknown[]) => mockOpenWebPage(...args),
}));

const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    back: (...args: unknown[]) => mockBack(...args),
    replace: jest.fn(),
    canGoBack: () => true,
  },
  useLocalSearchParams: () => ({ id: 'e1' }),
  useSegments: () => [],
}));

import MarziEventsScreen from '../app/marzi-events';
import MarziEventDetailScreen from '../app/marzi-events/[id]';
import type { MarziEvent, MarziEventDetail } from '../src/lib/marzi-events';

// 7:00 pm in India on Sunday 20 December 2026 — in the future for these tests.
const STARTS = '2026-12-20T13:30:00.000Z';
const BOOKING_URL =
  'https://marzi.life/events/e1/register?utm_source=one_community_app&utm_medium=app';

const event = (extra: Partial<MarziEvent> = {}): MarziEvent => ({
  id: 'e1',
  title: 'Karaoke Night',
  tagline: 'Sing loudly, laugh freely.',
  imageUrl: 'https://cdn.example/hero.webp',
  startsAt: STARTS,
  city: 'Mumbai',
  venue: 'Funkaar, Andheri West',
  priceRupees: 699,
  free: false,
  tiered: false,
  seatsLeft: 20,
  soldOut: false,
  booked: false,
  badge: null,
  eyebrow: null,
  bookingUrl: BOOKING_URL,
  ...extra,
});

const detail = (extra: Partial<MarziEventDetail> = {}): MarziEventDetail => ({
  ...event(),
  about: 'An evening of classic songs with our 50+ circle.',
  endsAt: null,
  address: 'Andheri West, Mumbai 400053',
  mapsUrl: null,
  bookingRef: null,
  ...extra,
});

const FREE = { free: true, priceRupees: 0 };

function renderWithClient(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const marziError = (code: string, status = 409) =>
  Object.assign(new Error(`Refused: ${code}`), { code, status });

beforeAll(() => {
  jest.useFakeTimers({ now: new Date('2026-12-04T10:00:00.000Z'), advanceTimers: true });
});
afterAll(() => {
  jest.useRealTimers();
});
beforeEach(() => {
  mockGet.mockReset();
  mockPost.mockReset();
  mockRefreshSession.mockReset();
  mockOpenWebPage.mockReset().mockResolvedValue(undefined);
  mockPush.mockReset();
});

describe('Marzi tab — the list', () => {
  it('lists Marzi events with their date, place and price', async () => {
    mockGet.mockResolvedValue({
      events: [
        event(),
        event({
          id: 'e2',
          title: 'Coffee Morning',
          city: 'Bangalore',
          venue: 'Third Wave',
          ...FREE,
        }),
      ],
      page: 1,
      hasNext: false,
    });
    renderWithClient(<MarziEventsScreen />);

    expect(await screen.findByText('Karaoke Night')).toBeTruthy();
    expect(screen.getByText('Coffee Morning')).toBeTruthy();
    expect(screen.getAllByText('Sun 20 Dec · 7:00 pm')).toHaveLength(2);
    expect(screen.getByText('Funkaar, Andheri West, Mumbai')).toBeTruthy();
    expect(screen.getByText('₹699')).toBeTruthy();
    expect(screen.getByText('Free')).toBeTruthy();
    expect(mockGet).toHaveBeenCalledWith('/marzi-events?page=1');
  });

  it('filters by city', async () => {
    mockGet.mockResolvedValue({
      events: [event(), event({ id: 'e2', title: 'Coffee Morning', city: 'Bangalore' })],
      page: 1,
      hasNext: false,
    });
    renderWithClient(<MarziEventsScreen />);

    fireEvent.press(await screen.findByText('Bangalore'));

    expect(screen.getByText('Coffee Morning')).toBeTruthy();
    expect(screen.queryByText('Karaoke Night')).toBeNull();
  });

  it('opens an event', async () => {
    mockGet.mockResolvedValue({ events: [event()], page: 1, hasNext: false });
    renderWithClient(<MarziEventsScreen />);

    fireEvent.press(await screen.findByLabelText(/^Karaoke Night/));

    expect(mockPush).toHaveBeenCalledWith('/marzi-events/e1');
  });

  it('says so when there are no events', async () => {
    mockGet.mockResolvedValue({ events: [], page: 1, hasNext: false });
    renderWithClient(<MarziEventsScreen />);
    expect(await screen.findByText('No Marzi events right now')).toBeTruthy();
  });

  it('offers a retry when the list cannot load', async () => {
    mockGet
      .mockRejectedValueOnce(new Error('Our service had a hiccup.'))
      .mockResolvedValueOnce({ events: [event()], page: 1, hasNext: false });
    renderWithClient(<MarziEventsScreen />);

    fireEvent.press(await screen.findByText('Try again'));

    expect(await screen.findByText('Karaoke Night')).toBeTruthy();
  });
});

describe('Marzi tab — an event', () => {
  it('books a free event here in one step, and shows the booking reference', async () => {
    mockGet.mockResolvedValue(detail(FREE));
    mockPost.mockResolvedValueOnce({ bookingRef: 'SCM-2026-1220-0042', status: 'CONFIRMED' });
    renderWithClient(<MarziEventDetailScreen />);

    fireEvent.press(await screen.findByText('Book my seat'));
    fireEvent.press(await screen.findByText('Yes, book my seat'));

    expect(await screen.findByText('Booking confirmed')).toBeTruthy();
    expect(screen.getByText('SCM-2026-1220-0042')).toBeTruthy();
    expect(mockPost).toHaveBeenCalledWith('/marzi-events/e1/bookings');
    expect(mockOpenWebPage).not.toHaveBeenCalled();
  });

  it('sends a paid event to the Marzi website to book and pay — never books it here', async () => {
    mockGet.mockResolvedValue(detail());
    renderWithClient(<MarziEventDetailScreen />);

    expect(await screen.findByText('₹699')).toBeTruthy();
    expect(screen.getByText('GST included')).toBeTruthy();
    fireEvent.press(screen.getByText('Book on Marzi website'));

    // (No signed link here — mockPost answers undefined — so the plain page opens.)
    await waitFor(() => expect(mockOpenWebPage).toHaveBeenCalledWith(BOOKING_URL));
    // It may ask for a sign-in link; it never books.
    expect(mockPost).not.toHaveBeenCalledWith('/marzi-events/e1/bookings');
  });

  it('shows a booked event as booked, with its reference', async () => {
    mockGet.mockResolvedValue(detail({ booked: true, bookingRef: 'SCM-9' }));
    renderWithClient(<MarziEventDetailScreen />);

    expect(await screen.findByText("You're booked")).toBeTruthy();
    expect(screen.getByText('SCM-9')).toBeTruthy();
    expect(screen.queryByText('Book on Marzi website')).toBeNull();
  });

  it('a full event cannot be booked', async () => {
    mockGet.mockResolvedValue(detail({ ...FREE, soldOut: true, seatsLeft: 0 }));
    renderWithClient(<MarziEventDetailScreen />);

    const button = await screen.findByLabelText('Sold out');
    expect(button.props.accessibilityState?.disabled).toBe(true);
    fireEvent.press(button);
    expect(mockPost).not.toHaveBeenCalled();
  });

  it('explains a refusal in plain words', async () => {
    mockGet.mockResolvedValue(detail(FREE));
    mockPost.mockRejectedValueOnce(marziError('SOLD_OUT'));
    renderWithClient(<MarziEventDetailScreen />);

    fireEvent.press(await screen.findByText('Book my seat'));
    fireEvent.press(await screen.findByText('Yes, book my seat'));

    expect(await screen.findByText('This event just filled up.')).toBeTruthy();
  });

  it('when Marzi says the event now needs paying, shows it fresh with the website button', async () => {
    mockGet
      .mockResolvedValueOnce(detail(FREE))
      .mockResolvedValue(detail({ free: false, priceRupees: 699 }));
    mockPost.mockRejectedValueOnce(marziError('PAYMENT_ON_WEBSITE'));
    renderWithClient(<MarziEventDetailScreen />);

    fireEvent.press(await screen.findByText('Book my seat'));
    fireEvent.press(await screen.findByText('Yes, book my seat'));

    expect(
      await screen.findByText('This event is booked and paid for on the Marzi website.'),
    ).toBeTruthy();
    expect(await screen.findByText('Book on Marzi website')).toBeTruthy();
    expect(screen.queryByText('Book my seat')).toBeNull();
  });

  it('shows a booking made on the Marzi website once the resident is back', async () => {
    mockGet
      .mockResolvedValueOnce(detail())
      .mockResolvedValue(detail({ booked: true, bookingRef: 'SCM-WEB-7' }));
    renderWithClient(<MarziEventDetailScreen />);

    fireEvent.press(await screen.findByText('Book on Marzi website'));

    expect(await screen.findByText("You're booked")).toBeTruthy();
    expect(screen.getByText('SCM-WEB-7')).toBeTruthy();
  });

  it('a failed refresh keeps the event on screen, under a banner — never a blank page', async () => {
    mockGet.mockResolvedValueOnce(detail()).mockRejectedValue(new Error('offline'));
    renderWithClient(<MarziEventDetailScreen />);

    // Returning from the website refreshes; this time the refresh fails.
    fireEvent.press(await screen.findByText('Book on Marzi website'));

    expect(await screen.findByText('Couldn’t refresh — showing what we had')).toBeTruthy();
    expect(screen.getByText('Karaoke Night')).toBeTruthy();
    expect(screen.queryByText('Couldn’t load this')).toBeNull();
  });
});
