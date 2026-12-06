/**
 * The staff foreground banner — while signed in it IS the notification (the
 * OS banner is suppressed in the foreground).
 *
 * What would make these fail: a banner drawn over the PIN lock (its Accept
 * would act without the PIN); an action that dismisses before the server
 * agreed, or fails silently; a button smaller than the touch target; the
 * Accept/Reject buttons nested inside the tappable card, where a screen
 * reader cannot reach them; colours that are not design-system tones.
 */
jest.mock('../src/lib/navigation', () => ({ appNavigator: { navigateWhenReady: jest.fn() } }));
jest.mock('../src/lib/notification-routes', () => ({
  ...jest.requireActual('../src/lib/notification-routes'),
  performNotificationAction: jest.fn(),
}));

import { Ionicons } from '@expo/vector-icons';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React, { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { tones } from '@marzi/tokens/native';

import { InAppBanner } from '../src/components/InAppBanner';
import {
  NotificationProvider,
  useNotificationBanner,
  type BannerNotification,
} from '../src/contexts/NotificationContext';
import { appNavigator } from '../src/lib/navigation';
import { performNotificationAction } from '../src/lib/notification-routes';
import { useLockStore } from '../src/store/lock.store';

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

let show: ((n: BannerNotification) => void) | null = null;
function Capture() {
  const { showBanner } = useNotificationBanner();
  useEffect(() => {
    show = showBanner;
  }, [showBanner]);
  return null;
}

function renderBanner() {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <NotificationProvider>
        <Capture />
        <InAppBanner />
      </NotificationProvider>
    </SafeAreaProvider>,
  );
}

const task: BannerNotification = {
  id: 't1',
  title: 'New task',
  body: 'Clean the lobby',
  type: 'staff_tasks',
  actionGroup: 'task_assignment',
  entityId: 'task-1',
  data: {},
};

const sizeOf = (el: { props: { style?: unknown } }) => {
  const s = StyleSheet.flatten(el.props.style) as Record<string, number | undefined>;
  return {
    w: Math.max(s.width ?? 0, s.minWidth ?? 0),
    h: Math.max(s.height ?? 0, s.minHeight ?? 0),
  };
};

beforeEach(() => {
  jest.clearAllMocks();
  useLockStore.setState({ locked: false });
});

it('stays hidden while the PIN lock is up', () => {
  useLockStore.setState({ locked: true });
  renderBanner();
  act(() => show!(task));
  expect(screen.queryByText('New task')).toBeNull();
});

it('opens the notification when tapped', () => {
  renderBanner();
  act(() => show!(task));
  fireEvent.press(screen.getByLabelText('New task. Clean the lobby'));
  expect(appNavigator.navigateWhenReady).toHaveBeenCalled();
  expect(screen.queryByText('New task')).toBeNull();
});

it('dismisses only once the server agreed', async () => {
  (performNotificationAction as jest.Mock).mockResolvedValueOnce(undefined);
  renderBanner();
  act(() => show!(task));
  await act(async () => {
    fireEvent.press(screen.getByLabelText('Accept'));
  });
  expect(performNotificationAction).toHaveBeenCalledWith('task_assignment', 'ACCEPT', 'task-1');
  expect(screen.queryByText('New task')).toBeNull();
});

it('says so when an action fails, and stays', async () => {
  (performNotificationAction as jest.Mock).mockRejectedValueOnce(new Error('No connection'));
  renderBanner();
  act(() => show!(task));
  await act(async () => {
    fireEvent.press(screen.getByLabelText('Accept'));
  });
  expect(screen.getByText('No connection')).toBeTruthy();
  expect(screen.getByText('New task')).toBeTruthy();
});

it('gives every button a full touch target', () => {
  renderBanner();
  act(() => show!(task));
  for (const name of ['Accept', 'Reject', 'Dismiss notification']) {
    const { w, h } = sizeOf(screen.getByLabelText(name));
    expect(Math.min(w || h, h)).toBeGreaterThanOrEqual(48);
  }
});

it('keeps the buttons outside the tappable card, so a screen reader reaches them', () => {
  renderBanner();
  act(() => show!(task));
  const card = screen.getByLabelText('New task. Clean the lobby');
  const inside = card.findAll((n) => n.props.accessibilityLabel === 'Accept');
  expect(inside).toHaveLength(0);
});

it('colours the notification with its design-system tone', () => {
  renderBanner();
  act(() => show!(task));
  expect(screen.UNSAFE_getAllByType(Ionicons)[0].props.color).toBe(tones.info.ink);
});
