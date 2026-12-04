/**
 * Staff → Community → Notices says who posted each notice. The society's
 * emergency broadcasts carry their author (Notice.createdBy, name only);
 * staff notices have none and are from the society office.
 *
 * What would make these fail: the card dropping the "Posted by" line, or a
 * blank / "undefined" where a guard expects a name.
 */
import { render, screen } from '@testing-library/react-native';

let mockNotices: unknown[] = [];
jest.mock('@tanstack/react-query', () => ({
  useQuery: () => ({
    data: mockNotices,
    isLoading: false,
    isError: false,
    error: null,
    refetch: jest.fn(),
  }),
}));
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../src/lib/api', () => ({ api: { get: jest.fn() } }));

import NoticesScreen from '../app/community/notices';

const base = {
  body: 'Assemble at gate 2',
  category: 'SAFETY',
  publishedAt: '2026-12-04T09:00:00.000Z',
  createdAt: '2026-12-04T09:00:00.000Z',
};

it('a society broadcast says who posted it', () => {
  mockNotices = [{ ...base, id: 'n-1', title: 'Fire drill', createdBy: { name: 'Ravi Kumar' } }];
  render(<NoticesScreen />);
  expect(screen.getByText('Posted by Ravi Kumar')).toBeTruthy();
});

it('a notice without an author is from the society office, never blank', () => {
  mockNotices = [{ ...base, id: 's-1', title: 'Uniform policy', category: 'POLICY' }];
  render(<NoticesScreen />);
  expect(screen.getByText('Posted by Society office')).toBeTruthy();
  expect(screen.queryByText(/undefined|null/)).toBeNull();
});

it('categories read as words on the chips and the pills — never codes', () => {
  mockNotices = [
    { ...base, id: 'n-1', title: 'Fire drill', category: 'SAFETY' },
    { ...base, id: 's-1', title: 'Uniform policy', category: 'POLICY' },
  ];
  render(<NoticesScreen />);
  // Each reads once on its filter chip and once on its notice's pill.
  expect(screen.getAllByText('Safety')).toHaveLength(2);
  expect(screen.getAllByText('Policy')).toHaveLength(2);
  expect(screen.queryByText('SAFETY')).toBeNull();
  expect(screen.queryByText('POLICY')).toBeNull();
});
