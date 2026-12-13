/**
 * The resident app shows Marzi's events only. Society events stay with the
 * society's admin, but links to the old screens still exist — in pushes
 * already on phones, in the notifications inbox, in bookmarks — so each old
 * route lands on Marzi events instead of a dead end.
 *
 * What would make these fail: an old events screen left rendering society
 * events (or crashing on a missing id), or redirecting anywhere else.
 */
import { render } from '@testing-library/react-native';
import type { ComponentType } from 'react';

const mockRedirect = jest.fn();
jest.mock('expo-router', () => ({
  Redirect: (props: { href: string }) => {
    mockRedirect(props.href);
    return null;
  },
  router: { replace: jest.fn(), push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ id: 'e1' }),
}));
jest.mock('../src/lib/api', () => ({ api: { get: jest.fn(), post: jest.fn() } }));
// Enough for an old screen to render, so a screen that still shows society
// events fails on the redirect assertion rather than on a missing provider.
jest.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: undefined, isPending: true, isLoading: true, refetch: jest.fn() }),
  useMutation: () => ({ mutate: jest.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));

const ROUTES: [string, () => ComponentType][] = [
  ['app/(tabs)/events', () => require('../app/(tabs)/events').default],
  ['app/events/index', () => require('../app/events/index').default],
  ['app/events/[id]/index', () => require('../app/events/[id]/index').default],
  ['app/events/[id]/feedback', () => require('../app/events/[id]/feedback').default],
];

beforeEach(() => mockRedirect.mockClear());

it.each(ROUTES)('%s redirects to Marzi events', (_name, load) => {
  const Screen = load();
  render(<Screen />);
  expect(mockRedirect).toHaveBeenCalledWith('/(tabs)/marzi');
});
