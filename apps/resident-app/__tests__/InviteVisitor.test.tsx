/**
 * Inviting a visitor needs their name. The Name field was optional, so a pass
 * could be made for nobody — the guard saw a blank name at the gate.
 *
 * What would make these fail: the pass made without a name, or made with
 * the name's stray spaces.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';

const mockMutate = jest.fn();
jest.mock('@tanstack/react-query', () => ({
  useMutation: () => ({ mutate: mockMutate, isPending: false }),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
  useQuery: () => ({ data: undefined, isLoading: false }),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
  useSegments: () => [],
}));
jest.mock('../src/lib/api', () => ({ api: { post: jest.fn(), get: jest.fn() } }));

import NewVisitorScreen from '../app/visitor/new';

beforeEach(() => mockMutate.mockReset());

it('will not make a pass without a name', () => {
  render(<NewVisitorScreen />);
  const button = screen.getByLabelText('Add visitor to expected list');
  expect(button.props.accessibilityState?.disabled).toBe(true);
  fireEvent.press(button);
  expect(mockMutate).not.toHaveBeenCalled();
});

it('makes the pass with the name trimmed', () => {
  render(<NewVisitorScreen />);
  fireEvent.changeText(screen.getByPlaceholderText('e.g. Rajan Mehta'), '  Rajan Mehta ');
  fireEvent.press(screen.getByLabelText('Add visitor to expected list'));
  expect(mockMutate).toHaveBeenCalledWith(expect.objectContaining({ name: 'Rajan Mehta' }));
});
