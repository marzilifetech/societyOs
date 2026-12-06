/**
 * Staff → My reviews and Performance, on the design system.
 *
 * What would make these fail: a rating carried by star colour alone; the
 * rating filter not filtering; reporting a review reachable only by a long
 * press (invisible to a screen reader, and to most people); a report sent
 * without a reason; a success or failure shown as a modal; a failed load on
 * Performance shown as "unavailable" instead of an error with a retry;
 * light-only colours at night.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';
import { ToastHost } from '@marzi/ui-native';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  Stack: { Screen: () => null },
}));
const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));

const mockPage = jest.fn();
jest.mock('../src/lib/unwrapped-get', () => ({
  getUnwrapped: (...args: unknown[]) => mockPage(...args),
}));
const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

import PerformanceScreen from '../app/reviews/performance';
import ReviewsScreen from '../app/reviews';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderScreen(Screen: () => React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <Screen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const review = (id: string, rating: number, name: string, comment: string) => ({
  id,
  rating,
  comment,
  createdAt: '2026-12-01T05:30:00.000Z',
  reviewer: { name, flat: '204' },
});

const PAGE = {
  items: [
    review('r1', 5, 'Asha Rao', 'Very helpful with the groceries'),
    review('r2', 2, 'Vikram Shah', 'Came late'),
  ],
  total: 2,
  page: 1,
  pageSize: 20,
  avgRating: 3.5,
};

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.colorScheme = 'light';
  mockPage.mockResolvedValue(PAGE);
  mockPost.mockResolvedValue({});
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

describe('my reviews', () => {
  it('reads each rating in words and filters by it', async () => {
    renderScreen(ReviewsScreen);
    expect(await screen.findByText('Very helpful with the groceries')).toBeTruthy();
    expect(screen.getByLabelText('Average 3.5 out of 5, from 2 reviews')).toBeTruthy();
    expect(within(screen.getByTestId('review-r1')).getByLabelText('5 out of 5 stars')).toBeTruthy();
    fireEvent.press(screen.getByRole('radio', { name: '1–2 stars' }));
    expect(screen.queryByText('Very helpful with the groceries')).toBeNull();
    expect(screen.getByText('Came late')).toBeTruthy();
  });

  it('reports a review from a visible button, with a reason', async () => {
    renderScreen(ReviewsScreen);
    await screen.findByText('Came late');
    fireEvent.press(screen.getByRole('button', { name: 'Report the review from Vikram Shah' }));
    const sheet = screen.getByTestId('report-sheet');
    const send = within(sheet).getByRole('button', { name: 'Send report' });
    expect(send.props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.changeText(within(sheet).getByLabelText('What is wrong with it?'), 'Not my task');
    await act(async () => {
      fireEvent.press(within(sheet).getByRole('button', { name: 'Send report' }));
    });
    expect(mockPost).toHaveBeenCalledWith('/staff/reviews/r2/flag', { reason: 'Not my task' });
    expect(await screen.findByText('Reported. The admin will look at it.')).toBeTruthy();
    expect(screen.queryByTestId('report-sheet')).toBeNull();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('keeps the report open with the reason when sending fails', async () => {
    mockPost.mockRejectedValueOnce(new Error('Already reported'));
    renderScreen(ReviewsScreen);
    await screen.findByText('Came late');
    fireEvent.press(screen.getByRole('button', { name: 'Report the review from Vikram Shah' }));
    fireEvent.changeText(screen.getByLabelText('What is wrong with it?'), 'Not my task');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send report' }));
    });
    expect(await screen.findByText('Already reported')).toBeTruthy();
    expect(screen.getByTestId('report-sheet')).toBeTruthy();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('says when there are none yet, and leads to performance', async () => {
    mockPage.mockResolvedValue({ ...PAGE, items: [], total: 0, avgRating: 0 });
    renderScreen(ReviewsScreen);
    expect(await screen.findByText('No reviews yet')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'See your performance' }));
    expect(router.push).toHaveBeenCalledWith('/reviews/performance');
  });

  it('draws from the dark palette at night', async () => {
    mockScheme.colorScheme = 'dark';
    renderScreen(ReviewsScreen);
    await screen.findByText('Came late');
    const bg = StyleSheet.flatten(screen.getByTestId('staff-reviews').props.style).backgroundColor;
    expect(bg).toBe(palettes.dark.background);
  });
});

describe('performance', () => {
  it('says when it could not be loaded, with a retry', async () => {
    mockGet.mockRejectedValue(new Error('Network Error'));
    renderScreen(PerformanceScreen);
    expect(await screen.findByText('Network Error')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Try again/ })).toBeTruthy();
  });

  it('shows the numbers in the dark palette at night', async () => {
    mockScheme.colorScheme = 'dark';
    mockGet.mockResolvedValue({
      avgRating: 4.6,
      count: 8,
      trend30d: [{ day: '2026-12-01', avg: 4 }],
      leaderboardRank: 3,
      leaderboardSize: 12,
    });
    renderScreen(PerformanceScreen);
    expect(await screen.findByLabelText('Rank 3 of 12 in your society')).toBeTruthy();
    const bg = StyleSheet.flatten(
      screen.getByTestId('staff-performance').props.style,
    ).backgroundColor;
    expect(bg).toBe(palettes.dark.background);
  });
});
