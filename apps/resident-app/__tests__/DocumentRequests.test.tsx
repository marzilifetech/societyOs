/**
 * Document requests, as the office leaves them. The only completed status
 * the backend writes is DELIVERED, which the screens did not know: the list
 * said "Pending", the detail printed "DELIVERED", and neither offered the
 * download or the rating. A rejected request never showed why.
 *
 * What would make these fail: DELIVERED unknown again; a download offered
 * with no file; the office's reason missing on a rejection.
 */
import { render, screen } from '@testing-library/react-native';

let mockData: unknown;
jest.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: mockData, isLoading: false, isError: false, refetch: jest.fn() }),
  useMutation: () => ({ mutate: jest.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ id: 'd1' }),
  useSegments: () => [],
}));
jest.mock('../src/lib/api', () => ({ api: { get: jest.fn(), post: jest.fn() } }));

import DocumentsScreen from '../app/documents';
import DocumentRequestDetail from '../app/documents/[id]';

const base = {
  id: 'd1',
  type: 'Maintenance Receipt',
  requestedAt: '2026-12-01T10:00:00.000Z',
};

it('the list says a delivered document is delivered', () => {
  mockData = [{ ...base, status: 'DELIVERED', url: 'https://files.example/d1.pdf' }];
  render(<DocumentsScreen />);
  expect(screen.getByText('Delivered')).toBeTruthy();
  expect(screen.queryByText('Pending')).toBeNull();
});

it('a delivered document can be downloaded and rated', () => {
  mockData = { ...base, status: 'DELIVERED', url: 'https://files.example/d1.pdf' };
  render(<DocumentRequestDetail />);
  expect(screen.getByText('Delivered')).toBeTruthy();
  expect(screen.getByText('Download Document')).toBeTruthy();
  expect(screen.getByText('Rate this Request')).toBeTruthy();
});

it('no download is offered when the office attached no file', () => {
  mockData = { ...base, status: 'DELIVERED', url: null };
  render(<DocumentRequestDetail />);
  expect(screen.queryByText('Download Document')).toBeNull();
});

it("a rejected request shows the office's reason", () => {
  mockData = { ...base, status: 'REJECTED', adminNotes: 'Dues pending for November' };
  render(<DocumentRequestDetail />);
  expect(screen.getByText('Rejected')).toBeTruthy();
  expect(screen.getByText('Dues pending for November')).toBeTruthy();
});
