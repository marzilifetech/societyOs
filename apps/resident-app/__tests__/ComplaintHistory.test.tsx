/**
 * Complaint History says what happened to each complaint. One the society
 * rejected read "Cancelled" — the resident had not cancelled anything — while
 * its detail screen said "Complaint Rejected".
 *
 * What would make this fail: REJECTED shown as "Cancelled" again.
 */
import { render, screen } from '@testing-library/react-native';

let mockRows: unknown[] = [];
jest.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: mockRows, isLoading: false, isError: false, refetch: jest.fn() }),
  useMutation: () => ({ mutate: jest.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useSegments: () => [],
  useLocalSearchParams: () => ({}),
}));
jest.mock('../src/lib/api', () => ({ api: { get: jest.fn() } }));

import ComplaintHistoryScreen from '../app/complaints/history';

it('a complaint the society rejected reads "Rejected", not "Cancelled"', () => {
  mockRows = [
    {
      id: 'c1',
      title: 'Loud music',
      status: 'REJECTED',
      category: 'NOISE',
      createdAt: '2026-12-01T10:00:00.000Z',
    },
  ];
  render(<ComplaintHistoryScreen />);
  expect(screen.getByText('Rejected')).toBeTruthy();
  expect(screen.queryByText('Cancelled')).toBeNull();
});
