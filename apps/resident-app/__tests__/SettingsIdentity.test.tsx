/**
 * Settings shows the resident's current name. It read the name stored at
 * sign-in, so after editing it in Profile the Settings card kept the old one
 * (and its initials) until the next sign-in.
 *
 * What would make this fail: Settings reading only the sign-in copy again.
 */
import { render, screen } from '@testing-library/react-native';

let mockProfile: unknown;
jest.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => ({
    data: queryKey[0] === 'resident-profile' ? mockProfile : undefined,
    isLoading: false,
    isError: false,
    refetch: jest.fn(),
  }),
  useMutation: () => ({ mutate: jest.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));
jest.mock('../src/lib/api', () => ({ api: { get: jest.fn(), post: jest.fn() } }));
jest.mock('../src/store/auth.store', () => {
  const state = { user: { id: 'u1', name: 'Ramesh' }, clearAuth: jest.fn() };
  const useAuthStore = (sel?: (s: typeof state) => unknown) => (sel ? sel(state) : state);
  useAuthStore.getState = () => state;
  return { useAuthStore };
});

import SettingsScreen from '../app/settings';

it('shows the name as it is now, with its initials — not the sign-in copy', () => {
  mockProfile = { user: { name: 'Ramesh Kumar' } };
  render(<SettingsScreen />);
  expect(screen.getByText('Ramesh Kumar')).toBeTruthy();
  expect(screen.getByText('RK')).toBeTruthy();
});

it('falls back to the sign-in name while the profile loads', () => {
  mockProfile = undefined;
  render(<SettingsScreen />);
  expect(screen.getByText('Ramesh')).toBeTruthy();
});
