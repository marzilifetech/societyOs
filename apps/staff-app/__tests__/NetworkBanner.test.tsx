/**
 * Tests for apps/staff-app/src/components/NetworkBanner.tsx
 *
 * staff-app had NO test for this component. It is written now, before the
 * component is considered for extraction, because the two apps' copies turned
 * out to disagree about something a reader would never spot in review:
 *
 *   staff-app:     setIsOffline(state.isConnected === false)
 *   resident-app:  setIsOffline(!state.isConnected)
 *
 * `isConnected` is `boolean | null`, and `null` means "NetInfo does not know
 * yet" — which is the normal state for the first moments after a cold start.
 * So staff-app treats unknown as online and stays quiet; resident-app treats
 * unknown as offline and flashes "No internet connection" at a resident whose
 * connection is fine.
 *
 * These tests pin BOTH behaviours, in both apps, so the divergence is asserted
 * rather than merely known. Neither is changed here: picking the semantics is a
 * product decision, and the loop does not make those.
 */

import { act, render } from '@testing-library/react-native';
import React from 'react';

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { addEventListener: jest.fn() },
}));

import NetInfo from '@react-native-community/netinfo';

import { NetworkBanner } from '../src/components/NetworkBanner';

const mockAddEventListener = NetInfo.addEventListener as unknown as jest.Mock;

describe('NetworkBanner', () => {
  let emit: ((state: { isConnected: boolean | null }) => void) | undefined;
  let unsubscribe: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    unsubscribe = jest.fn();
    mockAddEventListener.mockImplementation(
      (cb: (state: { isConnected: boolean | null }) => void) => {
        emit = cb;
        return unsubscribe;
      },
    );
  });

  it('renders nothing before NetInfo has said anything', () => {
    expect(render(<NetworkBanner />).toJSON()).toBeNull();
  });

  it('shows the banner when the phone goes offline', () => {
    const { getByText } = render(<NetworkBanner />);
    act(() => emit?.({ isConnected: false }));
    expect(getByText(/No internet/)).toBeTruthy();
  });

  it('hides the banner again when connectivity returns', () => {
    const { toJSON } = render(<NetworkBanner />);
    act(() => emit?.({ isConnected: false }));
    expect(toJSON()).not.toBeNull();
    act(() => emit?.({ isConnected: true }));
    expect(toJSON()).toBeNull();
  });

  it('treats isConnected === null as ONLINE and stays quiet', () => {
    // THE DIVERGENCE. `null` is NetInfo's "I do not know yet", which is the
    // normal state right after a cold start. staff-app's `=== false` check
    // stays quiet; resident-app's `!state.isConnected` would show the banner.
    // staff-app's is the safer reading: a spurious "no internet" on every cold
    // start trains people to ignore the banner, which costs you the one time it
    // is true.
    const { toJSON } = render(<NetworkBanner />);
    act(() => emit?.({ isConnected: null }));
    expect(toJSON()).toBeNull();
  });

  it('is fully visible the moment it appears, never faded in', () => {
    // Same regression resident-app hit: an Animated value never reaches a view
    // mounted after its screen's first render on RN 0.81 + old architecture,
    // and this banner only mounts when the phone goes offline — so a fade-in
    // left an empty band where the message should be.
    const { getByTestId } = render(<NetworkBanner />);
    act(() => emit?.({ isConnected: false }));
    const el = getByTestId('network-banner');
    const flat = Object.assign({}, ...[el.props.style].flat(Infinity).filter(Boolean)) as {
      opacity?: number;
    };
    expect(flat.opacity ?? 1).toBe(1);
  });

  it('announces itself to a screen reader', () => {
    const { getByTestId } = render(<NetworkBanner />);
    act(() => emit?.({ isConnected: false }));
    const el = getByTestId('network-banner');
    expect(el.props.accessibilityRole).toBe('alert');
    expect(el.props.accessibilityLiveRegion).toBe('polite');
  });

  it('unsubscribes from NetInfo on unmount', () => {
    render(<NetworkBanner />).unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});
