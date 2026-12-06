/**
 * The full-screen "didn't load" card that ten staff screens share.
 *
 * What would make these fail: the card keeping a light-only colour at night
 * (it read the scheme itself and fell back to fixed greys); the retry action
 * losing its own label where retrying is not the fix (a resident's number in
 * the staff app must offer "Sign in with a different number"); the
 * underlying failure no longer shown, so nobody can tell offline from a
 * server fault.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { palettes } from '@marzi/tokens/native';

const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
}));

import { DesignSystemRoot } from '../src/components/DesignSystemRoot';
import { ErrorCard } from '../src/components/ErrorCard';

const renderCard = (props: Parameters<typeof ErrorCard>[0]) =>
  render(
    <DesignSystemRoot fontsReady>
      <ErrorCard {...props} />
    </DesignSystemRoot>,
  );

beforeEach(() => {
  mockScheme.colorScheme = 'light';
});

it('says what failed, why, and offers Try again', () => {
  const onRetry = jest.fn();
  renderCard({ message: 'Your tasks could not be loaded.', detail: 'Network Error', onRetry });
  expect(screen.getByText('Your tasks could not be loaded.')).toBeTruthy();
  expect(screen.getByText('Network Error')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(onRetry).toHaveBeenCalledTimes(1);
});

it('names the real action when retrying is not it', () => {
  renderCard({ message: 'No staff access.', onRetry: jest.fn(), retryLabel: 'Sign in again' });
  expect(screen.getByRole('button', { name: 'Sign in again' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
});

it('has no button when there is nothing to retry', () => {
  renderCard({ message: 'Gone.' });
  expect(screen.queryByRole('button')).toBeNull();
});

it('draws from the dark palette at night', () => {
  mockScheme.colorScheme = 'dark';
  renderCard({ message: 'Gone.' });
  const bg = StyleSheet.flatten(screen.getByTestId('error-card').props.style).backgroundColor;
  expect(bg).toBe(palettes.dark.background);
});
