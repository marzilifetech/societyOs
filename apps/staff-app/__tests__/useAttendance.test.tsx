/**
 * The check-in gate judges the fix taken AT check-in, not the one captured
 * when the Duty tab first mounted (which can be minutes old and metres away).
 *
 * Whatever stops a check-in is a `notice` the Duty card shows beside the
 * button — not a system Alert that hides the screen until dismissed and
 * ignores the design system. What would make these fail: a problem shown as
 * an Alert, a stale notice surviving a new attempt, or the late check-in
 * losing its way to the reason form.
 */
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  // The hook refreshes its fix on focus; in a test, "focus" is the mount.
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(() => cb(), [cb]);
  },
}));
jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn().mockResolvedValue(false),
  isEnrolledAsync: jest.fn().mockResolvedValue(false),
  authenticateAsync: jest.fn(),
}));
jest.mock('../src/lib/permissions', () => ({
  checkPermission: jest.fn().mockResolvedValue({ granted: true, outcome: 'granted' }),
  ensurePermission: jest.fn().mockResolvedValue({ granted: true, outcome: 'granted' }),
}));
jest.mock('../src/lib/api', () => ({ api: { post: jest.fn() } }));
jest.mock('../src/lib/unwrapped-get', () => ({
  getUnwrapped: jest.fn(async (path: string) =>
    path === '/staff/society'
      ? { geofenceCenter: { lat: 19.076, lng: 72.8777 }, geofenceRadius: 100 }
      : {},
  ),
  getUnwrappedArray: jest.fn().mockResolvedValue([]),
}));
jest.mock('../src/store/auth.store', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ user: { id: 'staff-1' } }),
}));

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import React from 'react';
import { Alert } from 'react-native';

import { useAttendance } from '../src/hooks/useAttendance';
import { api } from '../src/lib/api';

const INSIDE = { coords: { latitude: 19.076, longitude: 72.8777, accuracy: 5 }, mocked: false };
// ~1.1 km north of the centre; the fence is 100 m.
const OUTSIDE = { coords: { latitude: 19.086, longitude: 72.8777, accuracy: 5 }, mocked: false };

const getPos = Location.getCurrentPositionAsync as jest.Mock;
const post = api.post as jest.Mock;

function renderAttendance() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return renderHook(() => useAttendance(1, 2026, false), { wrapper });
}

beforeAll(() => {
  (Location as unknown as { hasServicesEnabledAsync: jest.Mock }).hasServicesEnabledAsync = jest
    .fn()
    .mockResolvedValue(true);
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  post.mockResolvedValue({});
});
afterEach(() => {
  expect(Alert.alert).not.toHaveBeenCalled();
});

it('checks in when the fresh fix is inside, though the tab mounted outside', async () => {
  getPos.mockResolvedValueOnce(OUTSIDE).mockResolvedValue(INSIDE);
  const { result } = renderAttendance();
  await waitFor(() => expect(result.current.distance).toBeGreaterThan(0));
  expect(result.current.insideGeofence).toBe(false);

  await act(async () => {
    await result.current.checkIn();
  });

  expect(result.current.notice).toBeNull();
  expect(post).toHaveBeenCalledWith(
    '/staff/check-in',
    expect.objectContaining({ lat: 19.076, lng: 72.8777 }),
  );
  // The chip follows the fresh fix too.
  expect(result.current.insideGeofence).toBe(true);
});

it('refuses when the fresh fix is outside, though the tab mounted inside', async () => {
  getPos.mockResolvedValueOnce(INSIDE).mockResolvedValue(OUTSIDE);
  const { result } = renderAttendance();
  await waitFor(() => expect(result.current.distance).toBe(0));

  await act(async () => {
    await result.current.checkIn();
  });

  expect(result.current.notice).toEqual({
    tone: 'warning',
    title: 'duty.outsideSocietyTitle',
    body: 'duty.outsideSocietyBody',
  });
  expect(post).not.toHaveBeenCalled();
});

it("leaves the final word to the server's OUTSIDE_GEOFENCE", async () => {
  getPos.mockResolvedValue(INSIDE);
  post.mockRejectedValueOnce(Object.assign(new Error('outside'), { code: 'OUTSIDE_GEOFENCE' }));
  const { result } = renderAttendance();
  await waitFor(() => expect(result.current.distance).toBe(0));

  await act(async () => {
    await result.current.checkIn();
  });

  expect(post).toHaveBeenCalledTimes(1);
  await waitFor(() =>
    expect(result.current.notice).toEqual({
      tone: 'danger',
      title: 'duty.couldNotCheckIn',
      body: expect.stringMatching(/outside the society/),
    }),
  );
});

it('after a late check-in, offers the reason form', async () => {
  const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };
  getPos.mockResolvedValue(INSIDE);
  post.mockResolvedValueOnce({ isLate: true });
  const { result } = renderAttendance();
  await waitFor(() => expect(result.current.distance).toBe(0));

  await act(async () => {
    await result.current.checkIn();
  });

  await waitFor(() =>
    expect(result.current.notice).toMatchObject({
      tone: 'warning',
      title: 'duty.lateCheckInTitle',
      body: 'duty.lateCheckInBody',
      action: { label: 'duty.addReason' },
    }),
  );
  act(() => result.current.notice?.action?.onPress());
  expect(router.push).toHaveBeenCalledWith('/attendance/late-reason');
});

it('after an early check-out, offers to say why', async () => {
  const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };
  getPos.mockResolvedValue(INSIDE);
  post.mockResolvedValueOnce({ isEarlyDeparture: true });
  const { result } = renderAttendance();

  act(() => result.current.checkOut());

  await waitFor(() =>
    expect(result.current.notice).toMatchObject({
      tone: 'warning',
      title: 'duty.earlyCheckOutTitle',
      body: 'duty.earlyCheckOutBody',
      action: { label: 'duty.addReason' },
    }),
  );
  expect(post).toHaveBeenCalledWith('/staff/check-out', {});
  act(() => result.current.notice?.action?.onPress());
  expect(router.push).toHaveBeenCalledWith('/attendance/early-reason');
});

it('an on-time check-out asks nothing', async () => {
  getPos.mockResolvedValue(INSIDE);
  post.mockResolvedValueOnce({ isEarlyDeparture: false });
  const { result } = renderAttendance();

  act(() => result.current.checkOut());

  await waitFor(() => expect(result.current.isCheckingOut).toBe(false));
  expect(post).toHaveBeenCalledWith('/staff/check-out', {});
  expect(result.current.notice).toBeNull();
});

it('clears the last problem on a new attempt, and on request', async () => {
  getPos.mockResolvedValue(OUTSIDE);
  const { result } = renderAttendance();
  await waitFor(() => expect(result.current.distance).toBeGreaterThan(0));
  await act(async () => {
    await result.current.checkIn();
  });
  expect(result.current.notice?.title).toBe('duty.outsideSocietyTitle');

  act(() => result.current.dismissNotice());
  expect(result.current.notice).toBeNull();

  await act(async () => {
    await result.current.checkIn();
  });
  getPos.mockResolvedValue(INSIDE);
  await act(async () => {
    await result.current.checkIn();
  });
  expect(result.current.notice).toBeNull();
  expect(post).toHaveBeenCalledTimes(1);
});

it('with a location problem already on the card, check-in retries the fix instead of repeating it', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  getPos.mockRejectedValueOnce(new Error('no fix')).mockResolvedValue(INSIDE);
  const { result } = renderAttendance();
  await waitFor(() => expect(result.current.locationIssue).toBe('error'));

  await act(async () => {
    await result.current.checkIn();
  });

  // The card's own location banner already says why; no second copy.
  expect(result.current.notice).toBeNull();
  expect(result.current.locationIssue).toBeNull();
  expect(getPos).toHaveBeenCalledTimes(2);
  // A retry, not a check-in: the guard presses again once the fix is good.
  expect(post).not.toHaveBeenCalled();
});
