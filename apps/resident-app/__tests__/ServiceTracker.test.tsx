/**
 * Services → a request's tracker: where it is, who is coming and when, and
 * the two things a resident can do with it (cancel while it is open; rate
 * it once it is done).
 *
 * What would make these fail: progress carried by colour alone; Cancel
 * asking for a reason the backend throws away (PATCH /cancel takes no body),
 * or confirming through a pop-up; a failed cancel closing the sheet; Cancel
 * offered once the work is done; rating offered for anything but a completed
 * request (the backend refuses the rest), or again once rated (the rating
 * is a Prisma Decimal string); a cancelled or rejected request looking as
 * if it were under way, or hiding the society's reason; a failed load shown
 * as anything but an error with a retry.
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
  useLocalSearchParams: () => ({ id: 's1' }),
  useSegments: () => [],
  // Refetch on focus; nothing to focus in a test.
  useFocusEffect: () => {},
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

import ServiceDetailScreen from '../app/services/[id]';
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
            <ServiceDetailScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const request = (status: string, extra: Record<string, unknown> = {}) => ({
  id: 's1',
  category: 'Plumber',
  description: 'Kitchen tap dripping',
  status,
  createdAt: '2026-12-05T05:00:00.000Z',
  preferredTime: '8 Dec, 10:00 AM',
  assignedTo: null,
  rating: null,
  ...extra,
});

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockPatch.mockResolvedValue({});
  mockPost.mockResolvedValue({});
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

it('says where the request is, step by step, and who is coming', async () => {
  mockGet.mockResolvedValue(request('ASSIGNED', { assignedTo: { user: { name: 'Ravi' } } }));
  renderTracker();
  expect(await screen.findByLabelText('Requested: done')).toBeTruthy();
  expect(screen.getByLabelText('Assigned: now')).toBeTruthy();
  expect(screen.getByLabelText('In progress: not yet')).toBeTruthy();
  expect(screen.getByLabelText('Completed: not yet')).toBeTruthy();
  expect(screen.getByText('Ravi')).toBeTruthy();
  expect(screen.getByText('8 Dec, 10:00 AM')).toBeTruthy();
  expect(mockGet).toHaveBeenCalledWith('/service-requests/s1');
});

it('an open request can be cancelled after one plain question', async () => {
  mockGet.mockResolvedValue(request('PENDING'));
  renderTracker();
  fireEvent.press(await screen.findByRole('button', { name: 'Cancel request' }));
  const sheet = screen.getByTestId('cancel-sheet');
  await act(async () => {
    fireEvent.press(within(sheet).getByRole('button', { name: 'Cancel this request' }));
  });
  expect(mockPatch).toHaveBeenCalledWith('/service-requests/s1/cancel', {});
  expect(await screen.findByText(/Request cancelled/)).toBeTruthy();
  expect(screen.queryByTestId('cancel-sheet')).toBeNull();
  expect(alertSpy).not.toHaveBeenCalled();
});

it('a failed cancel is said in the sheet, which stays open', async () => {
  mockGet.mockResolvedValue(request('ASSIGNED'));
  mockPatch.mockRejectedValueOnce(new Error('Network Error'));
  renderTracker();
  fireEvent.press(await screen.findByRole('button', { name: 'Cancel request' }));
  await act(async () => {
    fireEvent.press(
      within(screen.getByTestId('cancel-sheet')).getByRole('button', {
        name: 'Cancel this request',
      }),
    );
  });
  expect(await within(screen.getByTestId('cancel-sheet')).findByText(/Network Error/)).toBeTruthy();
  expect(alertSpy).not.toHaveBeenCalled();
});

it('a completed request is rated, not cancelled', async () => {
  mockGet.mockResolvedValue(request('COMPLETED'));
  renderTracker();
  fireEvent.press(await screen.findByRole('button', { name: 'Rate the service' }));
  expect(screen.queryByRole('button', { name: 'Cancel request' })).toBeNull();
  const sheet = screen.getByTestId('rating-sheet');
  fireEvent.press(within(sheet).getByRole('radio', { name: '5 stars' }));
  fireEvent.changeText(within(sheet).getByLabelText('Comments (optional)'), 'On time, tidy');
  await act(async () => {
    fireEvent.press(within(sheet).getByRole('button', { name: 'Send rating' }));
  });
  expect(mockPost).toHaveBeenCalledWith('/service-requests/s1/rate', {
    rating: 5,
    note: 'On time, tidy',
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

it('a cancelled request says so instead of showing progress', async () => {
  mockGet.mockResolvedValue(request('CANCELLED'));
  renderTracker();
  expect(await screen.findByText('This request was cancelled.')).toBeTruthy();
  expect(screen.queryByLabelText(/: now$/)).toBeNull();
  expect(screen.queryByRole('button', { name: 'Cancel request' })).toBeNull();
});

it('a rejected request says so, with the society’s reason', async () => {
  mockGet.mockResolvedValue(request('REJECTED', { rejectedReason: 'No plumber this week.' }));
  renderTracker();
  expect(await screen.findByText('The society could not take this request up.')).toBeTruthy();
  expect(screen.getByText('No plumber this week.')).toBeTruthy();
  expect(screen.queryByLabelText(/: now$/)).toBeNull();
});

it('a failed load is an error with a retry', async () => {
  mockGet.mockRejectedValue(new Error('Network Error'));
  renderTracker();
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
});
