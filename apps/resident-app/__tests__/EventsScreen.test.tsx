/**
 * The Events tab: the society's own events, from GET /events, with a place
 * booked or given up in one tap. Runs against a real QueryClient, so the
 * mutations and the refetch after them behave as they do in the app.
 *
 * What would make these fail: a past event listed under upcoming or offered
 * a Register button; a date printed in the phone's zone instead of India's;
 * a full event greying out the button when the server would put the
 * resident on the waitlist (it did — nobody could ever join one); a place
 * given up with a single stray tap; a failed load drawn as "no events".
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Alert } from 'react-native';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');

const mockGet = jest.fn();
const mockPost = jest.fn();
const mockPatch = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
    patch: (...args: unknown[]) => mockPatch(...args),
  },
}));

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  },
  useSegments: () => [],
}));

import EventsScreen from '../app/events';

type Registration = { status: 'REGISTERED' | 'WAITLISTED' } | null;

// 7:00 pm in India on Sunday 20 December 2026; "now" is 4 December.
const NOW = '2026-12-04T10:00:00.000Z';
const STARTS = '2026-12-20T13:30:00.000Z';

const event = (extra: Record<string, unknown> = {}) => ({
  id: 'e1',
  title: 'Yoga in the park',
  description: 'Gentle stretches for every body.',
  category: 'SPORTS',
  eventDate: STARTS,
  eventTime: '7:00 PM',
  venue: 'Clubhouse lawn',
  capacity: 40,
  registrationCount: 12,
  myRegistration: null as Registration,
  ...extra,
});

const pastEvent = event({
  id: 'e0',
  title: 'Diwali Mela',
  category: 'FESTIVAL',
  eventDate: '2026-11-01T12:30:00.000Z',
  venue: 'Central courtyard',
});

function renderWithClient(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const headers = () => screen.getAllByRole('header').map((h) => String(h.props.children));

beforeAll(() => {
  jest.useFakeTimers({ now: new Date(NOW), advanceTimers: true });
});
afterAll(() => {
  jest.useRealTimers();
});
beforeEach(() => {
  mockGet.mockReset();
  mockPost.mockReset().mockResolvedValue(undefined);
  mockPatch.mockReset().mockResolvedValue(undefined);
  mockPush.mockReset();
});

describe('Events tab — the list', () => {
  it('lists upcoming events before past ones, dated in India time', async () => {
    mockGet.mockResolvedValue([pastEvent, event()]);
    renderWithClient(<EventsScreen />);

    expect(await screen.findByText('Yoga in the park')).toBeTruthy();
    expect(mockGet).toHaveBeenCalledWith('/events');
    const order = headers();
    expect(order.indexOf('Upcoming events')).toBeGreaterThanOrEqual(0);
    expect(order.indexOf('Upcoming events')).toBeLessThan(order.indexOf('Past events'));
    expect(screen.getByText('Sun 20 Dec · 7:00 pm')).toBeTruthy();
    expect(screen.getByText('Clubhouse lawn')).toBeTruthy();
    expect(screen.getByText('Sports')).toBeTruthy();
    expect(screen.getByText('12 of 40 places taken')).toBeTruthy();
  });

  it('opens an event when its title is tapped', async () => {
    mockGet.mockResolvedValue([event()]);
    renderWithClient(<EventsScreen />);
    fireEvent.press(await screen.findByText('Yoga in the park'));
    expect(mockPush).toHaveBeenCalledWith('/events/e1');
  });

  it('offers nothing to book on a past event', async () => {
    mockGet.mockResolvedValue([pastEvent]);
    renderWithClient(<EventsScreen />);
    expect(await screen.findByText('Diwali Mela')).toBeTruthy();
    expect(screen.queryByLabelText('Register for Diwali Mela')).toBeNull();
    // Only past events: say there is nothing coming up, and still list them.
    expect(screen.getByText('Nothing coming up right now.')).toBeTruthy();
  });

  it('says plainly when the society has no events at all', async () => {
    mockGet.mockResolvedValue([]);
    renderWithClient(<EventsScreen />);
    expect(await screen.findByText('No events yet')).toBeTruthy();
  });

  it('says a failed load failed, and tries again on request', async () => {
    mockGet.mockRejectedValueOnce(new Error('Network down')).mockResolvedValue([event()]);
    renderWithClient(<EventsScreen />);

    fireEvent.press(await screen.findByText('Try again'));
    expect(await screen.findByText('Yoga in the park')).toBeTruthy();
    expect(screen.queryByText('No events yet')).toBeNull();
  });
});

describe('Events tab — booking a place', () => {
  it('registers in one tap and then shows the place as booked', async () => {
    mockGet
      .mockResolvedValueOnce([event()])
      .mockResolvedValue([
        event({ registrationCount: 13, myRegistration: { status: 'REGISTERED' } }),
      ]);
    renderWithClient(<EventsScreen />);

    fireEvent.press(await screen.findByLabelText('Register for Yoga in the park'));
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/events/e1/register', {}));
    expect(await screen.findByText('You’re registered')).toBeTruthy();
    expect(screen.queryByLabelText('Register for Yoga in the park')).toBeNull();
  });

  it('offers the waitlist on a full event instead of a dead button', async () => {
    mockGet.mockResolvedValue([event({ registrationCount: 40 })]);
    renderWithClient(<EventsScreen />);

    expect(await screen.findByText('All 40 places are taken')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Join the waitlist for Yoga in the park'));
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/events/e1/register', {}));
  });

  it('shows a waitlisted resident where they stand, with a way off the list', async () => {
    mockGet.mockResolvedValue([
      event({ registrationCount: 40, myRegistration: { status: 'WAITLISTED' } }),
    ]);
    renderWithClient(<EventsScreen />);

    expect(await screen.findByText('On the waitlist')).toBeTruthy();
    expect(screen.getByLabelText('Leave the waitlist for Yoga in the park')).toBeTruthy();
  });

  it('asks before giving up a place, and keeps it when told to', async () => {
    mockGet.mockResolvedValue([event({ myRegistration: { status: 'REGISTERED' } })]);
    renderWithClient(<EventsScreen />);

    fireEvent.press(await screen.findByLabelText('Cancel registration for Yoga in the park'));
    expect(screen.getByText('Give up your place?')).toBeTruthy();
    fireEvent.press(screen.getByText('Keep my place'));
    expect(screen.queryByText('Give up your place?')).toBeNull();
    expect(mockPatch).not.toHaveBeenCalled();

    fireEvent.press(screen.getByLabelText('Cancel registration for Yoga in the park'));
    fireEvent.press(screen.getByText('Give up my place'));
    await waitFor(() =>
      expect(mockPatch).toHaveBeenCalledWith('/events/e1/cancel-registration', {}),
    );
  });

  // In a toast, not an Alert that blocks the screen until it is dismissed.
  it('says so when a registration fails', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockGet.mockResolvedValue([event()]);
    mockPost.mockRejectedValue(new Error('Registration closed'));
    renderWithClient(
      <ToastHost>
        <EventsScreen />
      </ToastHost>,
    );

    fireEvent.press(await screen.findByLabelText('Register for Yoga in the park'));
    expect(await screen.findByText('Couldn’t register you. Registration closed')).toBeTruthy();
    expect(alert).not.toHaveBeenCalled();
    alert.mockRestore();
  });
});
