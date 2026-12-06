/**
 * apps/staff-app/src/components/BootScreen.tsx — what a guard sees between
 * the native splash and the first screen: the shared ui-native BootScreen in
 * this app's splash colour.
 *
 * What would make these fail: a colour that no longer matches the native
 * splash (launch visibly jumps); the native splash never handed over; a
 * spinner flashing on a fast launch; a slow launch left without words.
 */

jest.mock('expo-splash-screen', () => ({
  hideAsync: jest.fn().mockResolvedValue(undefined),
}));

import { act, render, screen } from '@testing-library/react-native';
import * as SplashScreen from 'expo-splash-screen';
import React from 'react';

import { REASSURE_DELAY_MS, SPINNER_DELAY_MS } from '@marzi/ui-native';

import { BootScreen, SPLASH_BACKGROUND } from '../src/components/BootScreen';

describe('BootScreen', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
  });
  afterEach(() => jest.useRealTimers());

  it('is the splash colour with nothing else at first', () => {
    render(<BootScreen />);
    expect(screen.getByTestId('boot-screen')).toHaveStyle({ backgroundColor: SPLASH_BACKGROUND });
    expect(screen.queryByTestId('boot-spinner')).toBeNull();
  });

  it('hands over from the native splash as soon as it is drawn', () => {
    render(<BootScreen />);
    expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
  });

  it('shows a spinner once launch is slow, and words when very slow', () => {
    render(<BootScreen />);
    act(() => {
      jest.advanceTimersByTime(SPINNER_DELAY_MS);
    });
    expect(screen.getByTestId('boot-spinner')).toBeTruthy();
    expect(screen.queryByText(/still loading/i)).toBeNull();
    act(() => {
      jest.advanceTimersByTime(REASSURE_DELAY_MS - SPINNER_DELAY_MS);
    });
    expect(screen.getByText(/still loading/i)).toBeTruthy();
  });

  it('is announced to screen readers as loading', () => {
    render(<BootScreen />);
    const root = screen.getByTestId('boot-screen');
    expect(root.props.accessibilityRole).toBe('progressbar');
    expect(root.props.accessibilityLabel).toBe('Loading, please wait');
  });

  it('matches app.json, so the native splash hands over invisibly', () => {
    const appJson = require('../app.json');
    expect(appJson.expo.splash.backgroundColor).toBe(SPLASH_BACKGROUND);
  });
});
