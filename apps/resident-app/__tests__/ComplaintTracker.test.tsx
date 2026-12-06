/**
 * Complaints → a complaint's tracker: where it is, what the society said,
 * and rating the resolution once it is resolved.
 *
 * What would make these fail: progress carried by colour alone; steps the
 * backend can never send ("Assigned", "In Progress" — ComplaintStatus has
 * neither), so a complaint under review looked stuck; a rejected complaint
 * showing progress, or hiding the society's reason; a rating that fails into
 * a pop-up, or closes the sheet; stars a screen reader cannot choose
 * between; asking again to rate something already rated (the rating is a
 * Prisma Decimal, so it arrives as a string); a failed load shown as
 * anything but an error with a retry.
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
  useLocalSearchParams: () => ({ id: 'c1' }),
  useSegments: () => [],
}));
const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

import ComplaintDetailScreen from '../app/complaints/[id]';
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
            <ComplaintDetailScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const complaint = (status: string, extra: Record<string, unknown> = {}) => ({
  id: 'c1',
  category: 'NOISE',
  title: 'Noise',
  description: 'Loud music after midnight',
  status,
  createdAt: '2026-12-05T05:00:00.000Z',
  isAnonymous: false,
  assignedStaff: null,
  adminNote: null,
  rating: null,
  ...extra,
});

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockPost.mockResolvedValue({});
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

it('says where the complaint is, step by step, in words', async () => {
  mockGet.mockResolvedValue(complaint('UNDER_REVIEW', { assignedStaff: 'Suresh' }));
  renderTracker();
  expect(await screen.findByLabelText('Raised: done')).toBeTruthy();
  expect(screen.getByLabelText('Being reviewed: now')).toBeTruthy();
  expect(screen.getByLabelText('Resolved: not yet')).toBeTruthy();
  expect(screen.queryByLabelText(/^Assigned:|^In progress:/)).toBeNull();
  expect(screen.getByText('Suresh')).toBeTruthy();
  expect(screen.getByText('Loud music after midnight')).toBeTruthy();
  expect(mockGet).toHaveBeenCalledWith('/complaints/c1');
});

it('a rejected complaint says so, with the society’s reason, instead of progress', async () => {
  mockGet.mockResolvedValue(complaint('REJECTED', { adminNote: 'This is a civic matter.' }));
  renderTracker();
  expect(await screen.findByText('The society did not take this complaint up.')).toBeTruthy();
  expect(screen.getByText('This is a civic matter.')).toBeTruthy();
  expect(screen.queryByLabelText(/: now$/)).toBeNull();
});

it('a resolved complaint is rated with stars a screen reader can choose', async () => {
  mockGet.mockResolvedValue(complaint('RESOLVED', { adminNote: 'Spoke to the flat.' }));
  renderTracker();
  expect(await screen.findByText('Spoke to the flat.')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Rate the resolution' }));
  const sheet = screen.getByTestId('rating-sheet');
  const sendRating = () => within(sheet).getByRole('button', { name: 'Send rating' });
  expect(sendRating().props.accessibilityState).toMatchObject({ disabled: true });
  fireEvent.press(within(sheet).getByRole('radio', { name: '4 stars' }));
  fireEvent.changeText(within(sheet).getByLabelText('Comments (optional)'), 'Quick, thanks');
  await act(async () => {
    fireEvent.press(sendRating());
  });
  expect(mockPost).toHaveBeenCalledWith('/complaints/c1/rate', {
    rating: 4,
    note: 'Quick, thanks',
  });
  expect(await screen.findByText(/Thank you for rating/)).toBeTruthy();
  expect(screen.queryByTestId('rating-sheet')).toBeNull();
  expect(alertSpy).not.toHaveBeenCalled();
});

it('a failed rating is said in the sheet, which stays open with the stars', async () => {
  mockGet.mockResolvedValue(complaint('RESOLVED'));
  mockPost.mockRejectedValueOnce(new Error('Network Error'));
  renderTracker();
  fireEvent.press(await screen.findByRole('button', { name: 'Rate the resolution' }));
  const sheet = screen.getByTestId('rating-sheet');
  fireEvent.press(within(sheet).getByRole('radio', { name: '2 stars' }));
  await act(async () => {
    fireEvent.press(within(sheet).getByRole('button', { name: 'Send rating' }));
  });
  expect(await within(screen.getByTestId('rating-sheet')).findByText(/Network Error/)).toBeTruthy();
  expect(
    within(screen.getByTestId('rating-sheet')).getByRole('radio', { name: '2 stars' }).props
      .accessibilityState,
  ).toMatchObject({ checked: true });
  expect(alertSpy).not.toHaveBeenCalled();
});

it('an already-rated complaint says what was given, and does not ask again', async () => {
  mockGet.mockResolvedValue(complaint('CLOSED', { rating: '4' }));
  renderTracker();
  expect(await screen.findByText('You rated this 4 out of 5.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Rate the resolution' })).toBeNull();
});

it('a failed load is an error with a retry', async () => {
  mockGet.mockRejectedValue(new Error('Network Error'));
  renderTracker();
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
});
