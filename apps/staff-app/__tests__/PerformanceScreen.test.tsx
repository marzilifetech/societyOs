/**
 * Staff → Performance shows what GET /staff/performance returns:
 * { avgRating, count, trend30d: [{ day, avg }], leaderboardRank,
 *   leaderboardSize }. The screen read other fields — totalTasks,
 * completionRate, leaderboardRank.position, a plain number array — so it
 * showed "#" and "of" with no numbers, Tasks 0, Completion 0%, and a flat
 * trend line.
 *
 * What would make these fail: reading fields the API does not send again.
 */
import { render, screen } from '@testing-library/react-native';

let mockData: unknown;
jest.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: mockData, isLoading: false }),
}));
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../src/lib/api', () => ({ api: { get: jest.fn() } }));
const mockCharts: unknown[] = [];
jest.mock('../src/components/review/TrendChart', () => ({
  TrendChart: ({ data }: { data: unknown }) => {
    mockCharts.push(data);
    return null;
  },
}));

import PerformanceScreen from '../app/reviews/performance';

it('shows the rank, the review count, the average and the 30-day trend the API sends', () => {
  mockData = {
    avgRating: 4.6,
    count: 8,
    trend30d: [
      { day: '2026-12-01', avg: 4 },
      { day: '2026-12-02', avg: 0 },
    ],
    leaderboardRank: 3,
    leaderboardSize: 12,
  };
  render(<PerformanceScreen />);

  expect(screen.getByText('#3')).toBeTruthy();
  expect(screen.getByText('of 12')).toBeTruthy();
  expect(screen.getByText('8')).toBeTruthy();
  expect(screen.getByText('Reviews')).toBeTruthy();
  expect(screen.getByText('4.6')).toBeTruthy();
  expect(screen.queryByText('Completion')).toBeNull();
  expect(mockCharts[mockCharts.length - 1]).toEqual([4, 0]);
});

it('no rank yet (no reviews in the society) shows no rank tile — and never a stray 0', () => {
  mockData = { avgRating: 0, count: 0, trend30d: [], leaderboardRank: 0, leaderboardSize: 5 };
  render(<PerformanceScreen />);
  expect(screen.queryByText(/^#/)).toBeNull();
  expect(screen.queryByText('of 5')).toBeNull();
});
