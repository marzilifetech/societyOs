/**
 * The foreground notification banner — how a resident with the app open
 * learns a visitor is at the gate. It must be ON SCREEN the moment it mounts:
 * it used to start 200dp above the screen and rely on an animation to slide
 * in, which never ran on device, so the alert stayed hidden.
 *
 * Also pinned: an Approve/Reject from the banner says whether it reached the
 * gate (a failure used to be swallowed, so a resident who tapped Approve
 * could leave a visitor waiting without knowing); the colours are design-system
 * tones; and when several notifications are waiting the banner says so and
 * offers the inbox instead of drip-feeding them one at a time.
 */

import { Ionicons } from '@expo/vector-icons';
import { render, screen, act, fireEvent } from '@testing-library/react-native';
import React, { useEffect } from 'react';
import { PanResponder, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { tones } from '@marzi/tokens/native';
import { ToastHost } from '@marzi/ui-native';

jest.mock('../src/lib/api', () => ({ api: { post: jest.fn().mockResolvedValue(undefined) } }));
jest.mock('../src/lib/deferred-navigation', () => ({
  appNavigator: { navigateWhenReady: jest.fn() },
}));

import { InAppBanner } from '../src/components/InAppBanner';
import {
  NotificationProvider,
  useNotificationBanner,
  type BannerNotification,
} from '../src/contexts/NotificationContext';
import { api } from '../src/lib/api';
import { appNavigator } from '../src/lib/deferred-navigation';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

let show: ((n: BannerNotification) => void) | null = null;
let dismiss: (() => void) | null = null;
function Capture() {
  const ctx = useNotificationBanner();
  useEffect(() => {
    show = ctx.showBanner;
    dismiss = ctx.dismiss;
  }, [ctx.showBanner, ctx.dismiss]);
  return null;
}

function renderBanner() {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ToastHost>
        <NotificationProvider>
          <Capture />
          <InAppBanner />
        </NotificationProvider>
      </ToastHost>
    </SafeAreaProvider>,
  );
}

/** Every translateY on the banner's ancestors-or-self, flattened. */
function translateYOf(text: string): number[] {
  const values: number[] = [];
  let node: any = screen.getByText(text);
  while (node) {
    const style = StyleSheet.flatten(node.props?.style);
    for (const t of style?.transform ?? []) {
      if ('translateY' in t) {
        const v = (t as any).translateY;
        values.push(typeof v === 'object' && v && '__getValue' in v ? v.__getValue() : Number(v));
      }
    }
    node = node.parent;
  }
  return values;
}

describe('InAppBanner', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    show = null;
  });
  afterEach(() => jest.useRealTimers());

  it('renders nothing until a notification arrives', () => {
    renderBanner();
    expect(screen.queryByText(/./)).toBeNull();
  });

  it('is on screen the moment a notification arrives — not parked above it', () => {
    renderBanner();
    act(() => {
      show!({
        id: 'n1',
        title: 'Visitor at the gate',
        body: 'Ravi Kumar is waiting',
        type: 'visitor_approvals',
        data: {},
      });
    });
    expect(screen.getByText('Visitor at the gate')).toBeTruthy();
    expect(screen.getByText('Ravi Kumar is waiting')).toBeTruthy();
    // No offset at all: nothing can leave it parked off-screen.
    translateYOf('Visitor at the gate').forEach((y) => expect(y).toBe(0));
  });

  it('a queued notification also appears in place once the first is dismissed', () => {
    renderBanner();
    act(() => {
      show!({ id: 'n1', title: 'First', body: 'one', data: {} });
    });
    act(() => {
      show!({ id: 'n2', title: 'Second', body: 'two', data: {} }); // queued behind the first
    });
    expect(screen.queryByText('Second')).toBeNull();
    act(() => {
      dismiss!();
    });
    expect(screen.getByText('Second')).toBeTruthy();
    translateYOf('Second').forEach((y) => expect(y).toBe(0));
  });

  it('a swipe up dismisses it on release — no animation to wait for', () => {
    const create = jest.spyOn(PanResponder, 'create');
    renderBanner();
    const gesture = create.mock.calls[0][0];
    act(() => {
      show!({ id: 'n1', title: 'First', body: 'one', data: {} });
      show!({ id: 'n2', title: 'Second', body: 'two', data: {} });
    });
    const release = (dy: number) =>
      act(() => gesture.onPanResponderRelease?.({} as never, { dy } as never));

    release(-20); // a short drag is not a dismissal
    expect(screen.getByText('First')).toBeTruthy();
    release(-80);
    expect(screen.queryByText('First')).toBeNull();
    // The next banner is simply there.
    expect(screen.getByText('Second')).toBeTruthy();
    translateYOf('Second').forEach((y) => expect(y).toBe(0));
    create.mockRestore();
  });

  const gateRequest: BannerNotification = {
    id: 'v1',
    title: 'Visitor at the gate',
    body: 'Ravi Kumar is waiting',
    type: 'visitor_approvals',
    actionGroup: 'visitor_approval',
    entityId: 'visit-1',
    data: { visitorName: 'Ravi Kumar' },
  };

  it('colours each kind of notification with a design-system tone', () => {
    renderBanner();
    act(() => {
      show!({
        id: 'd1',
        title: 'Parcel at the gate',
        body: 'Amazon',
        type: 'deliveries',
        data: {},
      });
    });
    expect(screen.UNSAFE_getByType(Ionicons).props.color).toBe(tones.info.ink);
  });

  it('gives Approve and Reject at least a full touch target', () => {
    renderBanner();
    act(() => show!(gateRequest));
    for (const name of ['Approve visitor', 'Reject visitor']) {
      const style = StyleSheet.flatten(screen.getByLabelText(name).props.style);
      expect(style.minHeight ?? style.height).toBeGreaterThanOrEqual(48);
    }
  });

  it('Approve sends the decision and confirms it reached the gate', async () => {
    renderBanner();
    act(() => show!(gateRequest));
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Approve visitor'));
    });
    expect(api.post).toHaveBeenCalledWith('/visitors/visit-1/decision', { action: 'APPROVE' });
    expect(screen.getByText(/Ravi Kumar.*let in|allowed in/i)).toBeTruthy();
  });

  it('says so when the answer did not reach the gate, instead of swallowing it', async () => {
    (api.post as jest.Mock).mockRejectedValueOnce(new Error('Network request failed'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    renderBanner();
    act(() => show!(gateRequest));
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Reject visitor'));
    });
    expect(api.post).toHaveBeenCalledWith('/visitors/visit-1/decision', { action: 'REJECT' });
    expect(screen.getByText(/didn’t reach the gate/)).toBeTruthy();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('says how many more are waiting, and offers the inbox', () => {
    renderBanner();
    act(() => {
      show!({ id: 'n1', title: 'First', body: 'one', data: {} });
      show!({ id: 'n2', title: 'Second', body: 'two', data: {} });
      show!({ id: 'n3', title: 'Third', body: 'three', data: {} });
    });
    fireEvent.press(screen.getByText('+2 more'));
    expect(appNavigator.navigateWhenReady).toHaveBeenCalledWith('/notifications');
    // All of them are in the inbox now; none is left to pop up afterwards.
    expect(screen.queryByText('First')).toBeNull();
    expect(screen.queryByText('Second')).toBeNull();
  });
});
