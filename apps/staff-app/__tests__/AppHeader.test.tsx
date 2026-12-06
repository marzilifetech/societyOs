/**
 * The staff screen header (src/components/ui/AppHeader.tsx): the maroon band
 * staff know, on the design system.
 *
 * What would make these fail: a back button under the 48dp touch target (it
 * was a 40dp circle); band or text colours that are not palette roles, so dark
 * mode (night duty) keeps day colours; the title no longer a heading for a
 * screen reader; a back button on a tab root.
 */
const mockBack = jest.fn();
jest.mock('expo-router', () => ({ router: { back: () => mockBack() } }));

import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet, Text as RNText, View } from 'react-native';

import { palette, paletteDark } from '@marzi/tokens/native';
import { TokensProvider } from '@marzi/ui-native';

import { AppHeader } from '../src/components/ui/AppHeader';

const style = (el: { props: { style?: unknown } }) =>
  StyleSheet.flatten(el.props.style as object) as Record<string, string | number | undefined>;

beforeEach(() => mockBack.mockClear());

it.each([
  ['light', palette],
  ['dark', paletteDark],
] as const)('draws the band and its text from palette roles (%s)', (scheme, p) => {
  render(
    <TokensProvider scheme={scheme}>
      <AppHeader title="Visitors" subtitle="Gate 2" />
    </TokensProvider>,
  );
  expect(style(screen.getByTestId('app-header')).backgroundColor).toBe(p.primary);
  expect(style(screen.getByText('Visitors')).color).toBe(p['primary-foreground']);
  expect(style(screen.getByText('Gate 2')).color).toBe(p['primary-band-foreground']);
});

it('names the screen as a heading', () => {
  render(<AppHeader title="Visitors" />);
  expect(screen.getByRole('header', { name: 'Visitors' })).toBeTruthy();
});

it.each([
  ['default', 48],
  ['senior', 56],
] as const)('gives Back a full touch target (%s)', (scale, min) => {
  render(
    <TokensProvider scale={scale}>
      <AppHeader title="Visitors" />
    </TokensProvider>,
  );
  const back = style(screen.getByRole('button', { name: 'Go back' }));
  expect(Number(back.minWidth)).toBeGreaterThanOrEqual(min);
  expect(Number(back.minHeight)).toBeGreaterThanOrEqual(min);
});

it('goes back, or does what the screen asks instead', () => {
  const onBack = jest.fn();
  const { rerender } = render(<AppHeader title="Visitors" />);
  fireEvent.press(screen.getByRole('button', { name: 'Go back' }));
  expect(mockBack).toHaveBeenCalledTimes(1);
  rerender(<AppHeader title="Visitors" onBack={onBack} />);
  fireEvent.press(screen.getByRole('button', { name: 'Go back' }));
  expect(onBack).toHaveBeenCalledTimes(1);
  expect(mockBack).toHaveBeenCalledTimes(1);
});

it('offers no Back on a tab root, and keeps the screen’s own action', () => {
  render(
    <AppHeader
      title="Tasks"
      showBack={false}
      right={
        <View>
          <RNText>Filter</RNText>
        </View>
      }
    />,
  );
  expect(screen.queryByRole('button', { name: 'Go back' })).toBeNull();
  expect(screen.getByText('Filter')).toBeTruthy();
});
