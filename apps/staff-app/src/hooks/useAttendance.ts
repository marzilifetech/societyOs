import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import * as LocalAuthentication from 'expo-local-authentication';
import * as Location from 'expo-location';
import { router, useFocusEffect } from 'expo-router';
import { useState, useRef, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';

import type { BannerProps } from '@marzi/ui-core';

import { api } from '../lib/api';
import {
  getPosition,
  checkGeofence,
  type Geofence,
  type LatLng,
  type PositionFailure,
} from '../lib/geo';
import i18nInstance from '../lib/i18n';
import { ensurePermission } from '../lib/permissions';
import { getUnwrapped, getUnwrappedArray } from '../lib/unwrapped-get';
import { useAuthStore } from '../store/auth.store';

type TodayAttendance = {
  checkIn?: string;
  checkOut?: string;
  isLate?: boolean;
  isEarlyDeparture?: boolean;
  earlyReason?: string | null;
};

type AttendanceHistoryRow = {
  id: string;
  date: string;
  status?: string;
  isLate?: boolean;
};

/** Polygon when the society drew one, or a circle. */
type StaffSociety = Geofence;

/** Server error codes for a refused check-in/out, mapped to what to tell the guard. */
function attendanceErrorMessage(err: unknown, fallback: string): string {
  switch ((err as { code?: string })?.code) {
    case 'LOCATION_REQUIRED':
      return 'Turn on location and try again — check-in confirms you are on society premises.';
    case 'OUTSIDE_GEOFENCE':
      return 'You appear to be outside the society. Move inside the premises and try again.';
    case 'NOT_CHECKED_IN':
      return 'You are not checked in.';
    default:
      return (err as Error)?.message || fallback;
  }
}

/**
 * What stopped (or followed) a check-in or check-out, for the Duty card to
 * show beside its button. These used to be system alerts, which cover the
 * screen until dismissed and ignore the design system; a banner stays put
 * while the guard reads it and walks to a window, and keeps its action (Try
 * again, Add a reason) next to the problem. Titles and bodies are the same
 * translated strings.
 */
export type AttendanceNotice = Pick<BannerProps, 'tone' | 'title' | 'body' | 'action'>;

export function useAttendance(month: number, year: number, monthCalendarOpen: boolean) {
  const { t } = useTranslation(undefined, { i18n: i18nInstance });
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const [position, setPosition] = useState<LatLng | null>(null);
  /** Why we have no fix, or null when we do. Drives the attendance UI. */
  const [locationIssue, setLocationIssue] = useState<PositionFailure | null>(null);
  const [notice, setNotice] = useState<AttendanceNotice | null>(null);
  const dismissNotice = useCallback(() => setNotice(null), []);
  const submitting = useRef(false);

  const { data: todayRecord, isPending: todayPending } = useQuery({
    queryKey: ['today-attendance'],
    queryFn: () => getUnwrapped<TodayAttendance>('/staff/attendance/today'),
    enabled: !!user,
    staleTime: 1000 * 60,
  });

  const { data: history = [], isLoading: historyLoading } = useQuery({
    queryKey: ['attendance-history', month, year],
    queryFn: () =>
      getUnwrappedArray<AttendanceHistoryRow>(`/staff/attendance?month=${month}&year=${year}`),
    select: (d): AttendanceHistoryRow[] => (Array.isArray(d) ? d : []),
    enabled: !!user && monthCalendarOpen,
  });

  const { data: society } = useQuery({
    queryKey: ['my-society'],
    queryFn: () =>
      getUnwrapped<StaffSociety>('/staff/society').catch(() => null as StaffSociety | null),
    enabled: !!user,
    staleTime: 1000 * 60 * 10,
  });

  /**
   * Acquire a fix, remembering WHY if we cannot.
   *
   * Prompting is deliberate here rather than passive: attendance is the first
   * thing a staff member does, and location is the point of the geofence, so
   * the ask is self-evident in context.
   */
  const refreshPosition = useCallback(async () => {
    const r = await getPosition();
    if (r.ok) {
      setPosition(r.position);
      setLocationIssue(null);
    } else {
      setPosition(null);
      setLocationIssue(r.reason);
    }
  }, []);

  // On every focus, not only the first mount: the Duty tab stays mounted, so a
  // guard who opened it at the gate and came back from inside the building
  // used to be judged (and shown the distance chip) by the old fix.
  useFocusEffect(
    useCallback(() => {
      void refreshPosition();
    }, [refreshPosition]),
  );

  // Drives the distance chip. The check-in gate re-judges the fresh fix it
  // takes itself (see runCheckIn).
  const { inside: insideGeofence, distance } = useMemo(
    () => checkGeofence(position, society),
    [position, society],
  );

  const checkInMutation = useMutation({
    mutationFn: async (payload: any) => {
      return api.post('/staff/check-in', payload);
    },
    onSuccess: (data: any) => {
      qc.invalidateQueries({ queryKey: ['today-attendance'] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      if (data?.isLate) {
        setNotice({
          tone: 'warning',
          title: t('duty.lateCheckInTitle'),
          body: t('duty.lateCheckInBody'),
          action: {
            label: t('duty.addReason'),
            onPress: () => router.push('/attendance/late-reason' as never),
          },
        });
      }
    },
    onError: (err: any) => {
      if (err?.status === 409 || /already checked in/i.test(err?.message ?? '')) {
        setNotice({
          tone: 'info',
          title: t('duty.alreadyCheckedInTitle'),
          body: t('duty.alreadyCheckedInBody'),
        });
        return;
      }
      setNotice({
        tone: 'danger',
        title: t('duty.couldNotCheckIn'),
        body: attendanceErrorMessage(err, t('duty.tryAgainShort')),
      });
    },
  });

  const checkOutMutation = useMutation({
    mutationFn: () => api.post<TodayAttendance | null>('/staff/check-out', {}),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['today-attendance'] });
      qc.invalidateQueries({ queryKey: ['attendance-history', month, year] });
      // The server judges "early" against the shift; the reason follows.
      if (data?.isEarlyDeparture) {
        setNotice({
          tone: 'warning',
          title: t('duty.earlyCheckOutTitle'),
          body: t('duty.earlyCheckOutBody'),
          action: {
            label: t('duty.addReason'),
            onPress: () => router.push('/attendance/early-reason' as never),
          },
        });
      }
    },
    onError: (err: unknown) =>
      setNotice({
        tone: 'danger',
        title: t('duty.couldNotCheckOut'),
        body: attendanceErrorMessage(err, t('duty.tryAgainShort')),
      }),
  });

  const checkedIn = !!todayRecord?.checkIn;
  const checkedOut = !!todayRecord?.checkOut;

  const checkIn = async () => {
    // Held for the WHOLE flow (GPS, biometric prompt, request): it used to be
    // set only right before the request, so repeated taps while the GPS or
    // fingerprint prompt was up stacked prompts and duplicate check-ins.
    if (submitting.current) return;
    submitting.current = true;
    // A new attempt: the last one's problem no longer applies.
    setNotice(null);
    try {
      await runCheckIn();
    } catch {
      // Failures are shown by the mutation's onError; nothing may escape as
      // an unhandled rejection from a button press.
    } finally {
      submitting.current = false;
    }
  };

  const runCheckIn = async () => {
    // "We cannot tell where you are" is a different problem from "you are not
    // here", and needs a different fix. Telling a staff member standing in the
    // lobby that they are outside the society is how you get them to stop
    // trusting the app.
    //
    // The Duty card already explains a location problem in its own banner,
    // with Try again, so pressing check-in here is that retry, not a second
    // copy of the same warning.
    if (locationIssue) {
      if (locationIssue === 'blocked' || locationIssue === 'permission') {
        await ensurePermission('location', {
          withRationale: locationIssue === 'permission',
          blockedMessage:
            'Check-in confirms you are on society premises, so it needs your location.',
        });
      }
      await refreshPosition();
      return;
    }

    const servicesOn = await Location.hasServicesEnabledAsync().catch(() => true);
    if (!servicesOn) {
      setNotice({
        tone: 'warning',
        title: t('duty.locationOffTitle'),
        body: t('duty.locationOffBody'),
      });
      return;
    }
    // A fresh, BOUNDED fix for the check-in itself (the mount-time one may be
    // minutes old). The old second fix had no timeout and could hang indoors.
    const fix = await getPosition({ prompt: false });
    if (fix.ok && fix.mocked) {
      setNotice({
        tone: 'danger',
        title: t('duty.mockLocationTitle'),
        body: t('duty.mockLocationBody'),
      });
      return;
    }
    const at = fix.ok ? fix.position : position;
    if (fix.ok) setPosition(fix.position);

    // Judge presence by the fix just taken: the tab's fix can be from where the
    // guard was minutes ago (outside the gate, or already gone home). This is
    // only the friendly early answer; the server re-checks the coordinates we
    // send and its OUTSIDE_GEOFENCE is final (see attendanceErrorMessage).
    const fence = checkGeofence(at, society);
    if (!fence.inside) {
      if (!at) {
        // A geofence is configured but no fix exists at all: that is "cannot
        // tell where you are", not "you are outside".
        setNotice({
          tone: 'warning',
          title: t('duty.locationOffTitle'),
          body: 'Could not get a GPS fix. Step outside or near a window and try again.',
        });
        return;
      }
      setNotice({
        tone: 'warning',
        title: t('duty.outsideSocietyTitle'),
        body: t('duty.outsideSocietyBody'),
      });
      return;
    }

    let biometricVerified = false;
    try {
      const has = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (has && enrolled) {
        const res = await LocalAuthentication.authenticateAsync({
          promptMessage: t('duty.verifyCheckIn'),
          fallbackLabel: t('duty.usePin'),
          disableDeviceFallback: false,
        });
        if (!res.success) {
          setNotice({ tone: 'info', title: t('duty.verificationCancelledTitle') });
          return;
        }
        biometricVerified = true;
      }
    } catch {
      // ignore
    }

    const deviceId = `${Platform.OS}-${Platform.Version ?? 'unknown'}`;
    await checkInMutation.mutateAsync({
      lat: at?.lat,
      lng: at?.lng,
      biometricVerified,
      deviceId,
    });
  };

  const checkOut = () => {
    if (submitting.current) return;
    submitting.current = true;
    setNotice(null);
    checkOutMutation.mutate(undefined, {
      onSettled: () => {
        submitting.current = false;
      },
    });
  };

  return {
    todayRecord,
    todayPending,
    history,
    historyLoading,
    position,
    distance,
    insideGeofence,
    /** Non-null when the fix failed; the attendance screen explains and retries. */
    locationIssue,
    refreshPosition,
    checkedIn,
    checkedOut,
    checkIn,
    checkOut,
    /** What stopped (or followed) the last attempt, for the Duty card. */
    notice,
    dismissNotice,
    isCheckingIn: checkInMutation.isPending,
    isCheckingOut: checkOutMutation.isPending,
  };
}
