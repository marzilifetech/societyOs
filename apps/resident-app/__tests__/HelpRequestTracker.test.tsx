/**
 * Concierge → a request's tracker: where it is, its details, and the two
 * things a resident can do with it (cancel before anyone takes it; rate it
 * once it is done).
 *
 * What would make these fail: progress carried by colour alone (the stepper
 * was green ticks and grey dots, silent to a screen reader); Cancel offered
 * after someone has taken the request (the desk refuses that); a cancel or a
 * rating that fails into a pop-up, or closes the sheet and loses the
 * reason; stars a screen reader cannot choose between; a rating sent
 * without stars; asking again to rate something already rated; a request
 * cancelled at the desk looking as if it were still under way; a failed
 * load shown as anything but an error with a retry.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

// The setup file stubs react-query; this screen's states ARE its query.
jest.unmock('@tanstack/react-query');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ id: 'h1' }),
  useSegments: () => [],
}));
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

import TrackRequestScreen from '../app/help-requests/[id]';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderTracker() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <TrackRequestScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const request = (status: string, extra: Record<string, unknown> = {}) => ({
  id: 'h1',
  category: 'Heavy Lifting',
  description: 'Move the sofa',
  status,
  createdAt: '2026-12-05T05:00:00.000Z',
  ...extra,
});

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockPatch.mockResolvedValue({});
  mockPost.mockResolvedValue({});
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

it('says where the request is, step by step, in words', async () => {
  mockGet.mockResolvedValue(request('IN_PROGRESS', { staffName: 'Ramesh' }));
  renderTracker();
  expect(await screen.findByLabelText('Requested: done')).toBeTruthy();
  expect(screen.getByLabelText('Assigned: done')).toBeTruthy();
  expect(screen.getByLabelText('On the way: now')).toBeTruthy();
  expect(screen.getByLabelText('Completed: not yet')).toBeTruthy();
  expect(screen.getByText('Ramesh')).toBeTruthy();
  expect(mockGet).toHaveBeenCalledWith('/concierge-requests/h1');
});

it('a request nobody has taken can be cancelled, with a reason', async () => {
  mockGet.mockResolvedValue(request('PENDING'));
  renderTracker();
  fireEvent.press(await screen.findByRole('button', { name: 'Cancel request' }));
  const sheet = screen.getByTestId('cancel-sheet');
  fireEvent.press(within(sheet).getByRole('radio', { name: 'No longer needed' }));
  fireEvent.changeText(within(sheet).getByLabelText('Anything else? (optional)'), 'Plans changed');
  await act(async () => {
    fireEvent.press(within(sheet).getByRole('button', { name: 'Cancel this request' }));
  });
  expect(mockPatch).toHaveBeenCalledWith('/concierge/h1/cancel', {
    reason: 'No longer needed — Plans changed',
  });
  expect(await screen.findByText(/Request cancelled/)).toBeTruthy();
  expect(screen.queryByTestId('cancel-sheet')).toBeNull();
  expect(alertSpy).not.toHaveBeenCalled();
});

it('once someone has taken it, Cancel is not offered', async () => {
  mockGet.mockResolvedValue(request('ASSIGNED'));
  renderTracker();
  await screen.findByLabelText('Assigned: now');
  expect(screen.queryByRole('button', { name: 'Cancel request' })).toBeNull();
});

it('a failed cancel is said in the sheet, which stays open with the reason', async () => {
  mockGet.mockResolvedValue(request('PENDING'));
  mockPatch.mockRejectedValueOnce(new Error('Network Error'));
  renderTracker();
  fireEvent.press(await screen.findByRole('button', { name: 'Cancel request' }));
  const sheet = screen.getByTestId('cancel-sheet');
  fireEvent.press(within(sheet).getByRole('radio', { name: 'Duplicate request' }));
  await act(async () => {
    fireEvent.press(within(sheet).getByRole('button', { name: 'Cancel this request' }));
  });
  expect(await within(screen.getByTestId('cancel-sheet')).findByText(/Network Error/)).toBeTruthy();
  expect(
    within(screen.getByTestId('cancel-sheet')).getByRole('radio', { name: 'Duplicate request' })
      .props.accessibilityState,
  ).toMatchObject({ checked: true });
  expect(alertSpy).not.toHaveBeenCalled();
});

it('a finished request is rated with stars a screen reader can choose', async () => {
  mockGet.mockResolvedValue(request('COMPLETED', { rating: null }));
  renderTracker();
  fireEvent.press(await screen.findByRole('button', { name: 'Rate the service' }));
  const sheet = screen.getByTestId('rating-sheet');
  const sendRating = () => within(sheet).getByRole('button', { name: 'Send rating' });
  expect(sendRating().props.accessibilityState).toMatchObject({ disabled: true });
  fireEvent.press(within(sheet).getByRole('radio', { name: '4 stars' }));
  expect(
    within(sheet).getByRole('radio', { name: '4 stars' }).props.accessibilityState,
  ).toMatchObject({ checked: true });
  fireEvent.changeText(within(sheet).getByLabelText('Comments (optional)'), 'Very kind');
  await act(async () => {
    fireEvent.press(sendRating());
  });
  expect(mockPost).toHaveBeenCalledWith('/concierge-requests/h1/rate', {
    rating: 4,
    review: 'Very kind',
  });
  expect(await screen.findByText(/Thank you for rating/)).toBeTruthy();
  expect(alertSpy).not.toHaveBeenCalled();
});

it('an already-rated request says what was given, and does not ask again', async () => {
  mockGet.mockResolvedValue(request('COMPLETED', { rating: '5' }));
  renderTracker();
  expect(await screen.findByText('You rated this 5 out of 5.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Rate the service' })).toBeNull();
});

it('a request cancelled at the desk says so instead of showing progress', async () => {
  mockGet.mockResolvedValue(request('CANCELLED'));
  renderTracker();
  expect(await screen.findByText('This request was cancelled.')).toBeTruthy();
  expect(screen.queryByLabelText(/: now$/)).toBeNull();
});

it('a failed load is an error with a retry', async () => {
  mockGet.mockRejectedValue(new Error('Network Error'));
  renderTracker();
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
});
