/**
 * One society event, from GET /events/:id. Runs against a real QueryClient.
 *
 * What would make these fail: the date printed in the phone's zone instead of
 * India's; a full event offering a dead button when the server would waitlist
 * the resident; a place given up with one stray tap; feedback offered to
 * someone who was not there, or not offered to someone who was; a failed load
 * with no way to try again.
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
const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockCanGoBack = true;
jest.mock('expo-router', () => ({
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    back: (...args: unknown[]) => mockBack(...args),
    replace: (...args: unknown[]) => mockReplace(...args),
    canGoBack: () => mockCanGoBack,
  },
  useLocalSearchParams: () => ({ id: 'e1' }),
  useSegments: () => [],
}));

import EventDetailScreen from '../app/events/[id]';

type Registration = { status: 'REGISTERED' | 'WAITLISTED' } | null;

// 7:00 pm in India on Sunday 20 December 2026; "now" is 4 December.
const NOW = '2026-12-04T10:00:00.000Z';

const event = (extra: Record<string, unknown> = {}) => ({
  id: 'e1',
  title: 'Yoga in the park',
  description: 'Gentle stretches for every body. Bring a mat if you have one.',
  category: 'SPORTS',
  eventDate: '2026-12-20T13:30:00.000Z',
  eventTime: '7:00 PM',
  venue: 'Clubhouse lawn',
  capacity: 40,
  registrationCount: 12,
  myRegistration: null as Registration,
  ...extra,
});
const PAST = { eventDate: '2026-11-01T12:30:00.000Z' };

function renderWithClient(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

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
  mockBack.mockReset();
  mockReplace.mockReset();
  mockCanGoBack = true;
});

it('shows what, when in India time, where, how full, and what it is about', async () => {
  mockGet.mockResolvedValue(event());
  renderWithClient(<EventDetailScreen />);

  expect(await screen.findByText('Yoga in the park')).toBeTruthy();
  expect(mockGet).toHaveBeenCalledWith('/events/e1');
  expect(screen.getByText('Sports')).toBeTruthy();
  expect(screen.getByText('Sunday, 20 December 2026 · 7:00 pm')).toBeTruthy();
  expect(screen.getByText('Clubhouse lawn')).toBeTruthy();
  expect(screen.getByText('12 of 40 places taken')).toBeTruthy();
  expect(
    screen.getByText('Gentle stretches for every body. Bring a mat if you have one.'),
  ).toBeTruthy();
});

it('registers in one tap', async () => {
  mockGet.mockResolvedValue(event());
  renderWithClient(<EventDetailScreen />);

  fireEvent.press(await screen.findByLabelText('Register for Yoga in the park'));
  await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/events/e1/register', {}));
});

it('offers the waitlist on a full event', async () => {
  mockGet.mockResolvedValue(event({ registrationCount: 40 }));
  renderWithClient(<EventDetailScreen />);

  expect(await screen.findByText('All 40 places are taken')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Join the waitlist for Yoga in the park'));
  await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/events/e1/register', {}));
});

it('asks before giving up a place', async () => {
  mockGet.mockResolvedValue(event({ myRegistration: { status: 'REGISTERED' } }));
  renderWithClient(<EventDetailScreen />);

  expect(await screen.findByText('You’re registered')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Cancel registration for Yoga in the park'));
  expect(mockPatch).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText('Give up my place'));
  await waitFor(() => expect(mockPatch).toHaveBeenCalledWith('/events/e1/cancel-registration', {}));
});

it('asks someone who went for feedback once it is over', async () => {
  mockGet.mockResolvedValue(event({ ...PAST, myRegistration: { status: 'REGISTERED' } }));
  renderWithClient(<EventDetailScreen />);

  fireEvent.press(await screen.findByText('Give feedback'));
  expect(mockPush).toHaveBeenCalledWith('/events/e1/feedback');
  expect(screen.queryByLabelText('Register for Yoga in the park')).toBeNull();
});

it('says a past event is over, with nothing to book and no feedback for non-attendees', async () => {
  mockGet.mockResolvedValue(event(PAST));
  renderWithClient(<EventDetailScreen />);

  expect(await screen.findByText('This event is over.')).toBeTruthy();
  expect(screen.queryByLabelText('Register for Yoga in the park')).toBeNull();
  expect(screen.queryByText('Give feedback')).toBeNull();
});

it('says a failed load failed, and tries again on request', async () => {
  mockGet.mockRejectedValueOnce(new Error('Network down')).mockResolvedValue(event());
  renderWithClient(<EventDetailScreen />);

  fireEvent.press(await screen.findByText('Try again'));
  expect(await screen.findByText('Yoga in the park')).toBeTruthy();
});

it('goes back to the Events tab when opened from a notification', async () => {
  mockCanGoBack = false;
  mockGet.mockResolvedValue(event());
  renderWithClient(<EventDetailScreen />);

  fireEvent.press(await screen.findByLabelText('Go back'));
  expect(mockReplace).toHaveBeenCalledWith('/(tabs)/events');
});

// In a toast, not an Alert that blocks the screen until it is dismissed.
it('says so when a registration fails', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  mockGet.mockResolvedValue(event());
  mockPost.mockRejectedValue(new Error('Registration closed'));
  renderWithClient(
    <ToastHost>
      <EventDetailScreen />
    </ToastHost>,
  );

  fireEvent.press(await screen.findByLabelText('Register for Yoga in the park'));
  expect(await screen.findByText('Couldn’t register you. Registration closed')).toBeTruthy();
  expect(alert).not.toHaveBeenCalled();
  alert.mockRestore();
});
