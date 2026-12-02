/**
 * Tests for apps/resident-app/src/components/NetworkBanner.tsx
 *
 * NetworkBanner subscribes to NetInfo and shows a banner when offline.
 */

import { render, act } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet } from 'react-native';

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: jest.fn(),
  },
}));
import NetInfo from '@react-native-community/netinfo';

const mockAddEventListener = NetInfo.addEventListener as jest.Mock;

import { NetworkBanner } from '../src/components/NetworkBanner';

describe('NetworkBanner', () => {
  let capturedCallback: ((state: any) => void) | undefined;
  let unsubscribe: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    unsubscribe = jest.fn();
    mockAddEventListener.mockImplementation((cb: (state: any) => void) => {
      capturedCallback = cb;
      return unsubscribe;
    });
  });

  it('renders null when online', () => {
    const { toJSON } = render(<NetworkBanner />);
    // Before any NetInfo event, isOffline=false → returns null
    expect(toJSON()).toBeNull();
  });

  it('treats isConnected === null as OFFLINE and shows the banner', () => {
    // CHARACTERISATION, not an endorsement. `isConnected` is `boolean | null`
    // and `null` is NetInfo's "I do not know yet" — the normal state for the
    // first moments after a cold start. This app checks `!state.isConnected`,
    // so unknown reads as offline and a resident whose connection is fine sees
    // "No internet connection" flash on launch.
    //
    // staff-app checks `state.isConnected === false` and stays quiet, and has a
    // test asserting that. The two apps disagree, the divergence is now pinned
    // in both directions, and neither is changed here: picking the semantics is
    // a product decision. staff-app's reading is the safer one — a spurious
    // offline banner on every cold start trains people to ignore it, which
    // costs you the one time it is true.
    const { toJSON } = render(<NetworkBanner />);
    act(() => {
      capturedCallback!({ isConnected: null });
    });
    expect(toJSON()).not.toBeNull();
  });

  it('renders banner when offline event fires', () => {
    const { getByText } = render(<NetworkBanner />);
    act(() => {
      capturedCallback!({ isConnected: false });
    });
    expect(getByText(/No internet connection/)).toBeTruthy();
  });

  it('is fully visible the moment it mounts — never faded in from transparent', () => {
    // Regression: it faded in from opacity 0 with Animated, which never
    // reaches a view mounted after its screen's first render on this RN
    // setup. On device residents saw an empty band, not the message.
    const { getByTestId } = render(<NetworkBanner />);
    act(() => {
      capturedCallback!({ isConnected: false });
    });
    const style = StyleSheet.flatten(getByTestId('network-banner').props.style);
    expect(style.opacity ?? 1).toBe(1);
    expect(getByTestId('network-banner').props.accessibilityRole).toBe('alert');
  });

  it('clears the status bar: padded by the top safe-area inset', () => {
    const { SafeAreaProvider } = require('react-native-safe-area-context');
    const metrics = {
      frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { top: 47, left: 0, right: 0, bottom: 34 },
    };
    const { getByTestId } = render(
      <SafeAreaProvider initialMetrics={metrics}>
        <NetworkBanner />
      </SafeAreaProvider>,
    );
    act(() => {
      capturedCallback!({ isConnected: false });
    });
    expect(StyleSheet.flatten(getByTestId('network-banner').props.style).paddingTop).toBe(47 + 12);
  });

  it('hides banner when back online', () => {
    const { toJSON } = render(<NetworkBanner />);
    act(() => {
      capturedCallback!({ isConnected: false });
    });
    act(() => {
      capturedCallback!({ isConnected: true });
    });
    expect(toJSON()).toBeNull();
  });

  it('calls NetInfo.addEventListener on mount', () => {
    render(<NetworkBanner />);
    expect(mockAddEventListener).toHaveBeenCalledTimes(1);
  });

  it('calls unsubscribe on unmount', () => {
    const { unmount } = render(<NetworkBanner />);
    unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});
