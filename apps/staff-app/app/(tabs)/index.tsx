import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles, shadows } from '@marzi/tokens/native';
import { statusToTone, type StatusTone } from '@marzi/ui-core';
import {
  Button,
  Card,
  EmptyState,
  IconButton,
  Skeleton,
  StatusChip,
  Tappable,
  Text,
  TextLink,
  useDesignSystem,
} from '@marzi/ui-native';

import { flatLabel, type ServiceRequest } from '@societyos/api-client';

import { ErrorCard } from '../../src/components/ErrorCard';
import { useLiveRefresh } from '../../src/hooks/useLiveRefresh';
import { HEALTH_ENABLED } from '../../src/lib/features';
import { HOUSEKEEPING_KEY, fetchMyHousekeeping } from '../../src/lib/housekeeping';
import i18nInstance from '../../src/lib/i18n';
import { isHousekeepingStaff, isSecurityStaff } from '../../src/lib/security-staff';
import { SOS_ACTIVE_KEY, fetchActiveSos } from '../../src/lib/sos';
import { designationLabel } from '../../src/lib/staff-labels';
import { isActiveTask } from '../../src/lib/task-status';
import { getUnwrapped, getUnwrappedArray } from '../../src/lib/unwrapped-get';
import { useAuthStore } from '../../src/store/auth.store';

type IconName = ComponentProps<typeof Ionicons>['name'];

type StaffHomeSummary = {
  checkedIn?: boolean;
  checkInTime?: string;
};

type TodayShift = {
  startTime?: string;
  endTime?: string;
  role?: string;
};

type AssignedTask = ServiceRequest;

/** Room at the end of the scroll so the Add Entry button never hides a task. */
const FAB_ROOM = 96;

function taskStatusStyleKey(status: string): 'PENDING' | 'ASSIGNED' | 'IN_PROGRESS' {
  if (status === 'ASSIGNED' || status === 'IN_PROGRESS') return status;
  return 'PENDING';
}

const httpStatus = (err: unknown) => (err as { status?: number } | null)?.status;
const errorMessage = (err: unknown) => (err as { message?: string } | null)?.message;

export default function StaffHomeScreen() {
  const { t } = useTranslation(undefined, { i18n: i18nInstance });
  const ds = useDesignSystem();
  const user = useAuthStore((s) => s.user);
  const [refreshing, setRefreshing] = useState(false);

  const {
    data: summary,
    isLoading: loadingSummary,
    isError: summaryError,
    error: summaryErr,
    isFetching: fetchingSummary,
    refetch: refetchSummary,
  } = useQuery({
    queryKey: ['staff-summary'],
    queryFn: () => getUnwrapped<StaffHomeSummary>('/staff/summary'),
    enabled: !!user,
    // Inherit the client default (retry: 2 with backoff). `retry: false` let a
    // SINGLE transient failure (a 502 blip, a lost packet between cell
    // towers) settle into the full-screen error, and nothing recovered it.
    refetchOnMount: true,
    refetchOnReconnect: 'always',
    // The app is often opened straight from a push at the gate; re-checking
    // on foreground is what makes a stale error self-heal.
    refetchOnWindowFocus: true,
  });

  const { data: staffProfile } = useQuery<{
    designation?: string;
    categories?: string[];
    department?: string;
  }>({
    queryKey: ['staff-profile-brief'],
    queryFn: () =>
      getUnwrapped<{ designation?: string; categories?: string[]; department?: string }>(
        '/staff/profile',
      ),
    enabled: !!user,
    staleTime: 1000 * 60 * 5,
  });

  const isDoctor = staffProfile?.designation === 'DOCTOR';
  const isSecurity = isSecurityStaff(staffProfile);
  const isHousekeeping = isHousekeepingStaff(staffProfile);

  const { data: pendingVisitors = [] } = useQuery<{ id: string }[]>({
    queryKey: ['staff-visitors-pending-count'],
    queryFn: () => getUnwrappedArray<{ id: string }>('/staff/visitors?approvalStatus=PENDING'),
    enabled: !!user && isSecurity,
    refetchInterval: 60_000,
  });

  const {
    data: myTasks = [],
    isLoading: loadingTasks,
    isError: tasksError,
    error: tasksErr,
    isFetching: fetchingTasks,
    refetch: refetchTasks,
  } = useQuery({
    queryKey: ['my-tasks'],
    queryFn: () => getUnwrappedArray<AssignedTask>('/service-requests/assigned'),
    enabled: !!user,
    // See the summary query above: `retry: false` made one blip terminal.
    refetchOnMount: true,
    refetchOnReconnect: 'always',
    refetchOnWindowFocus: true,
  });

  const { data: todayShifts = [] } = useQuery({
    queryKey: ['shifts-today'],
    queryFn: () =>
      getUnwrappedArray<TodayShift>('/staff/shifts?range=today').catch(() => [] as TodayShift[]),
    enabled: !!user,
  });

  // Bell badge: unread NotificationLog rows. Polled so the count stays
  // roughly fresh even when the app missed a foreground listener.
  const { data: unread, refetch: refetchUnread } = useQuery<{ count: number }>({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => getUnwrapped<{ count: number }>('/notifications/unread-count'),
    refetchInterval: 60_000,
    enabled: !!user,
  });
  const unreadInbox = unread?.count ?? 0;

  // Open SOS alerts in the society. A push is the primary signal, but a guard
  // who missed it (phone off, notifications muted by the OEM) must still see
  // an emergency the moment they open the app. The realtime `sos:new` event
  // refreshes it at once; the 60 s poll covers a dropped connection.
  const { data: openSos = [], refetch: refetchSos } = useQuery({
    queryKey: SOS_ACTIVE_KEY,
    queryFn: fetchActiveSos,
    enabled: !!user,
    refetchInterval: 60_000,
  });
  useLiveRefresh('sos:new', SOS_ACTIVE_KEY, !!user);
  const sosNeedingHelp = openSos.filter((a) => a.status === 'ACTIVE').length;

  // Shown only to staff who have housekeeping jobs assigned.
  const { data: housekeeping = [] } = useQuery({
    queryKey: HOUSEKEEPING_KEY,
    queryFn: fetchMyHousekeeping,
    enabled: !!user,
    staleTime: 5 * 60_000,
  });
  const openHousekeeping = housekeeping.filter(
    (j) => j.status !== 'COMPLETED' && j.status !== 'CANCELLED',
  ).length;

  // Work still to do. A job the resident cancelled or the office closed is
  // not: it counted as "Pending" here for good.
  const pendingTasks = myTasks.filter((task) => isActiveTask(task.status));
  const doneToday = myTasks.filter((task) => {
    // `resolvedAt` is the completion time the API sends; this read
    // `completedAt`, which it never did, so "done today" was always 0.
    if (task.status !== 'COMPLETED' || !task.resolvedAt) return false;
    return new Date(task.resolvedAt).toDateString() === new Date().toDateString();
  }).length;
  const totalToday = pendingTasks.length + doneToday;

  if (summaryError && tasksError && !fetchingSummary && !fetchingTasks) {
    // A 403 is NOT a loading failure: the account is not a staff member (a
    // resident signed into the staff app), so /staff/* is refused outright.
    // "Try again" can never succeed there; signing in with a staff number is
    // the fix.
    if (httpStatus(summaryErr) === 403 || httpStatus(tasksErr) === 403) {
      return (
        <ErrorCard
          message="This account doesn’t have staff access."
          detail="You’re signed in with a number that isn’t registered as staff for this society. Sign in with your staff number, or ask your supervisor to register this one."
          retryLabel="Sign in with a different number"
          onRetry={() => {
            // clearAuth() alone only nulls the store: the router still sits
            // on (tabs) and the root auth gate has already run, so without
            // the explicit replace the button appeared to do nothing.
            void (async () => {
              await useAuthStore.getState().clearAuth();
              router.replace('/(auth)/society-select' as never);
            })();
          }}
        />
      );
    }

    return (
      <ErrorCard
        message={t('home.loadError')}
        detail={errorMessage(summaryErr) ?? errorMessage(tasksErr)}
        onRetry={() => {
          void refetchSummary();
          void refetchTasks();
        }}
      />
    );
  }

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.allSettled([refetchSummary(), refetchTasks(), refetchSos(), refetchUnread()]);
    setRefreshing(false);
  };

  const hour = new Date().getHours();
  let greeting = t('home.greeting.evening');
  if (hour < 12) greeting = t('home.greeting.morning');
  else if (hour < 17) greeting = t('home.greeting.afternoon');

  let weatherIcon = '🌆';
  if (hour < 6) weatherIcon = '🌙';
  else if (hour < 11) weatherIcon = '🌤️';
  else if (hour < 17) weatherIcon = '☀️';

  const todayShift = todayShifts?.[0];
  const shiftStart = todayShift?.startTime ?? '09:00';
  const shiftEnd = todayShift?.endTime ?? '18:00';
  const designation = designationLabel(staffProfile?.designation);
  // Before i18n has a language, en-IN: `undefined-IN` throws in toLocale*.
  const lang = i18nInstance.language;
  const locale = !lang || lang === 'en' ? 'en-IN' : `${lang}-IN`;

  let activeTasks;
  if (loadingTasks) {
    activeTasks = (
      <View style={styles.stack} accessibilityLabel="Loading tasks">
        <Skeleton height={72} radius={radiusRoles.card} />
        <Skeleton height={72} radius={radiusRoles.card} />
      </View>
    );
  } else if (pendingTasks.length === 0) {
    activeTasks = (
      <Card padding="none">
        <EmptyState icon="checkmark-done-outline" title={t('home.noActiveTasks')} />
      </Card>
    );
  } else {
    activeTasks = (
      <View style={styles.stack}>
        {pendingTasks.slice(0, 5).map((task) => (
          <TaskCard key={task.id} task={task} />
        ))}
        {pendingTasks.length > 5 ? (
          <View style={styles.centred}>
            <TextLink onPress={() => router.push('/(tabs)/tasks' as never)}>
              {t('home.viewAllTasks', { count: pendingTasks.length })}
            </TextLink>
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <SafeAreaView
      testID="staff-home"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: FAB_ROOM }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void onRefresh()}
            tintColor={ds.colors['primary-ink']}
            colors={[ds.colors['primary-ink']]}
          />
        }
      >
        {/* The maroon band staff know: who they are, and the inbox. */}
        <View
          style={[
            styles.band,
            {
              backgroundColor: ds.colors.primary,
              paddingHorizontal: ds.sizes.screenPadding,
              paddingTop: ds.sizes.sectionGap,
              paddingBottom: ds.sizes.sectionGap * 2.5,
            },
          ]}
        >
          <View style={styles.flex1}>
            <Text variant="body" style={{ color: ds.colors['primary-band-foreground'] }}>
              {greeting},
            </Text>
            <Text
              variant="title2"
              accessibilityRole="header"
              style={{ color: ds.colors['primary-foreground'] }}
            >
              {user?.name ?? t('home.staffFallback')}
            </Text>
            {/* What they do; nothing while it loads, never the role "STAFF". */}
            {designation ? (
              <Text variant="caption" style={{ color: ds.colors['primary-band-foreground'] }}>
                {designation}
              </Text>
            ) : null}
          </View>
          <View>
            <IconButton
              tone="inverse"
              icon="notifications-outline"
              onPress={() => router.push('/notifications' as never)}
              accessibilityLabel={
                unreadInbox > 0
                  ? t('notifications.bell.unread', {
                      count: unreadInbox,
                      defaultValue: `Notifications, ${unreadInbox} unread`,
                    })
                  : t('notifications.inbox.title', 'Notifications')
              }
            />
            {unreadInbox > 0 ? (
              <View
                pointerEvents="none"
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={[styles.badge, { backgroundColor: ds.colors.destructive }]}
              >
                <Text
                  variant="caption"
                  weight={700}
                  style={{ color: ds.colors['destructive-foreground'] }}
                >
                  {unreadInbox > 99 ? '99+' : unreadInbox}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        <View
          style={{
            paddingHorizontal: ds.sizes.screenPadding,
            gap: ds.sizes.sectionGap,
            marginTop: -ds.sizes.sectionGap * 1.5,
          }}
        >
          {sosNeedingHelp > 0 ? (
            <Tappable
              onPress={() => router.push('/sos/alerts' as never)}
              accessibilityRole="button"
              accessibilityLabel={
                sosNeedingHelp === 1
                  ? '1 SOS alert needs help. Open.'
                  : `${sosNeedingHelp} SOS alerts need help. Open.`
              }
              style={[
                styles.row,
                shadows.cardRaised,
                {
                  backgroundColor: ds.colors.destructive,
                  borderRadius: radiusRoles.card,
                  padding: ds.sizes.cardPadding,
                  minHeight: ds.sizes.touchTargetLg,
                },
              ]}
            >
              <Ionicons
                name="alert-circle"
                size={ds.sizes.iconLg}
                color={ds.colors['destructive-foreground']}
              />
              <View style={styles.flex1}>
                <Text variant="headline" style={{ color: ds.colors['destructive-foreground'] }}>
                  {sosNeedingHelp === 1
                    ? 'SOS: someone needs help'
                    : `${sosNeedingHelp} SOS alerts need help`}
                </Text>
                <Text variant="caption" style={{ color: ds.colors['destructive-foreground'] }}>
                  Tap to see who and where
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={ds.sizes.iconMd}
                color={ds.colors['destructive-foreground']}
              />
            </Tappable>
          ) : null}

          {/* Today's briefing. */}
          <Card>
            <View style={styles.between}>
              <Text variant="headline">{t('home.briefingTitle')}</Text>
              <Text variant="title3" accessibilityElementsHidden importantForAccessibility="no">
                {weatherIcon}
              </Text>
            </View>
            {loadingSummary ? (
              <View style={styles.stackTight}>
                <Skeleton width="60%" height={14} />
                <Skeleton width="45%" height={14} />
              </View>
            ) : (
              <View style={styles.stackTight}>
                <Text variant="body" tone="muted">
                  {todayShift
                    ? t('home.shiftScheduled', { start: shiftStart, end: shiftEnd })
                    : t('home.noShift')}
                </Text>
                <Text variant="body" tone="muted">
                  {t('home.pendingDoneToday', { pending: pendingTasks.length, done: doneToday })}
                </Text>
              </View>
            )}
          </Card>

          {/* Today in three numbers. */}
          <View style={styles.statRow}>
            <StatTile label={t('home.statTasks')} value={totalToday} tone="neutral" />
            <StatTile label={t('home.statDone')} value={doneToday} tone="success" />
            <StatTile label={t('home.statPending')} value={pendingTasks.length} tone="progress" />
          </View>

          {/* Attendance. */}
          <Card>
            <View style={styles.between}>
              <View style={styles.flex1}>
                <Text variant="bodyStrong">
                  {summary?.checkedIn ? t('home.checkedIn') : t('home.notCheckedIn')}
                </Text>
                {summary?.checkedIn && summary.checkInTime ? (
                  <Text variant="caption" tone="muted">
                    {t('home.since', {
                      time: new Date(summary.checkInTime).toLocaleTimeString(locale, {
                        hour: '2-digit',
                        minute: '2-digit',
                      }),
                    })}
                  </Text>
                ) : null}
              </View>
              <Button
                size="sm"
                tone={summary?.checkedIn ? 'outline' : 'primary'}
                onPress={() => router.push('/(tabs)/attendance' as never)}
              >
                {summary?.checkedIn ? t('home.checkOut') : t('home.checkIn')}
              </Button>
            </View>
          </Card>

          {/* The next shift, on the cream band. */}
          {todayShift ? (
            <View
              style={[
                styles.stackTight,
                {
                  backgroundColor: ds.colors.band,
                  borderRadius: radiusRoles.card,
                  padding: ds.sizes.cardPadding,
                },
              ]}
            >
              <Text variant="overline" tone="primary">
                {t('home.upcomingShift')}
              </Text>
              <Text variant="headline">{todayShift.role ?? t('home.shiftFallback')}</Text>
              <Text variant="body" tone="muted">
                {shiftStart} – {shiftEnd}
              </Text>
              <View style={styles.start}>
                <TextLink onPress={() => router.push('/attendance/shifts' as never)}>
                  {t('home.viewAllShifts')}
                </TextLink>
              </View>
            </View>
          ) : null}

          {/* Quick actions. */}
          <View style={styles.stack}>
            <Text variant="headline" accessibilityRole="header">
              {t('home.quickActions')}
            </Text>
            <View style={styles.grid}>
              <QuickTile
                icon="time-outline"
                label={t('home.actionCheckIn')}
                onPress={() => router.push('/(tabs)/attendance' as never)}
              />
              <QuickTile
                icon="construct-outline"
                label={t('home.actionViewTasks')}
                onPress={() => router.push('/(tabs)/tasks' as never)}
              />
              <QuickTile
                icon="hand-left-outline"
                label={t('helpRequests.title')}
                onPress={() => router.push('/help-requests' as never)}
              />
              {openHousekeeping > 0 ? (
                <QuickTile
                  icon="sparkles-outline"
                  label={`Housekeeping (${openHousekeeping})`}
                  onPress={() => router.push('/housekeeping' as never)}
                />
              ) : null}
              {isHousekeeping ? (
                <QuickTile
                  icon="shirt-outline"
                  label="Laundry"
                  onPress={() => router.push('/laundry' as never)}
                />
              ) : null}
              <QuickTile
                icon="qr-code-outline"
                label={t('home.actionGateScan')}
                onPress={() => router.push('/scan/qr' as never)}
              />
              {isSecurity ? (
                <QuickTile
                  icon="shield-checkmark-outline"
                  label={`Visitors${pendingVisitors.length ? ` (${pendingVisitors.length})` : ''}`}
                  onPress={() => router.push('/visitors' as never)}
                />
              ) : null}
              {isSecurity ? (
                <QuickTile
                  icon="list-outline"
                  label="Gate log"
                  onPress={() => router.push('/visitors/log' as never)}
                />
              ) : null}
              {isSecurity ? (
                <QuickTile
                  icon="people-outline"
                  label="Daily help"
                  onPress={() => router.push('/daily-help' as never)}
                />
              ) : null}
              {isSecurity ? (
                <QuickTile
                  icon="keypad-outline"
                  label="Enter code"
                  onPress={() => router.push('/scan/qr?entry=code' as never)}
                />
              ) : null}
              {isSecurity ? (
                <QuickTile
                  icon="cube-outline"
                  label="Parcels"
                  onPress={() => router.push('/parcels' as never)}
                />
              ) : null}
              {isSecurity ? (
                <QuickTile
                  icon="car-outline"
                  label="Parking"
                  onPress={() => router.push('/parking' as never)}
                />
              ) : null}
              {isSecurity ? (
                <QuickTile
                  icon="walk-outline"
                  label="Rounds"
                  onPress={() => router.push('/rounds' as never)}
                />
              ) : null}
              {isSecurity ? (
                <QuickTile
                  icon="alert-circle-outline"
                  label="Report incident"
                  onPress={() => router.push('/incidents/new' as never)}
                />
              ) : null}
              <QuickTile
                icon="calendar-outline"
                label={t('home.actionApplyLeave')}
                onPress={() => router.push('/leave/new' as never)}
              />
              <QuickTile
                icon="star-outline"
                label={t('home.actionMyReviews')}
                onPress={() => router.push('/reviews' as never)}
              />
              <QuickTile
                icon="megaphone-outline"
                label="Notices"
                // Staff notices and the society's emergency broadcasts. /welfare
                // read only StaffNotice rows (none).
                onPress={() => router.push('/community/notices' as never)}
              />
            </View>
          </View>

          {/* Doctor portal: gated by HEALTH_ENABLED (Play health policy), see src/lib/features.ts. */}
          {HEALTH_ENABLED && isDoctor ? (
            <Tappable
              onPress={() => router.push('/doctor' as never)}
              accessibilityRole="button"
              accessibilityLabel="Doctor portal. Appointments and availability."
              style={[
                styles.row,
                {
                  backgroundColor: ds.colors.primary,
                  borderRadius: radiusRoles.card,
                  padding: ds.sizes.cardPadding,
                  minHeight: ds.sizes.touchTargetLg,
                },
              ]}
            >
              <View style={styles.flex1}>
                <Text variant="headline" style={{ color: ds.colors['primary-foreground'] }}>
                  Doctor portal
                </Text>
                <Text variant="caption" style={{ color: ds.colors['primary-band-foreground'] }}>
                  Appointments and availability
                </Text>
              </View>
              <Ionicons
                name="medkit-outline"
                size={ds.sizes.iconMd}
                color={ds.colors['primary-foreground']}
              />
            </Tappable>
          ) : null}

          {/* Work still to do. */}
          <View style={styles.stack}>
            <Text variant="headline" accessibilityRole="header">
              {t('home.activeTasks')}
            </Text>
            {activeTasks}
          </View>
        </View>
      </ScrollView>

      {/* One primary action on Home: a new visitor or delivery entry. SOS
          lives under Profile → Emergency / SOS. */}
      <View style={[styles.fab, { right: ds.sizes.screenPadding, bottom: ds.sizes.sectionGap }]}>
        <Button
          size="lg"
          icon="add"
          onPress={() => router.push('/entry/new' as never)}
          accessibilityLabel="Add visitor or delivery entry"
        >
          Add Entry
        </Button>
      </View>
    </SafeAreaView>
  );
}

/** One of today's numbers, on its tone's surface. */
function StatTile({ label, value, tone }: { label: string; value: number; tone: StatusTone }) {
  const ds = useDesignSystem();
  const colours = ds.tones[tone];
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={[
        styles.stat,
        {
          backgroundColor: colours.surface,
          borderColor: colours.border,
          borderRadius: radiusRoles.card,
          padding: ds.sizes.cardPadding - 4,
        },
      ]}
    >
      <Text variant="title2" style={{ color: colours.ink, fontVariant: ['tabular-nums'] }}>
        {value}
      </Text>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
    </View>
  );
}

/** A labelled tile: the icon never stands alone. */
function QuickTile({
  icon,
  label,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  const ds = useDesignSystem();
  const chip = ds.sizes.touchTarget - 4;
  return (
    <Tappable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[
        styles.tile,
        shadows.card,
        {
          backgroundColor: ds.colors.card,
          borderColor: ds.colors['card-border'],
          borderRadius: radiusRoles.card,
          padding: ds.sizes.cardPadding - 4,
          minHeight: ds.sizes.touchTargetLg * 2,
        },
      ]}
    >
      <View
        style={[
          styles.tileIcon,
          { width: chip, height: chip, borderRadius: chip / 2, backgroundColor: ds.colors.band },
        ]}
      >
        <Ionicons name={icon} size={ds.sizes.iconMd} color={ds.colors['primary-ink']} />
      </View>
      <Text variant="label" numberOfLines={2} style={styles.centredText}>
        {label}
      </Text>
    </Tappable>
  );
}

function TaskCard({ task }: { task: AssignedTask }) {
  const { t } = useTranslation(undefined, { i18n: i18nInstance });
  const key = taskStatusStyleKey(task.status);
  const label = t(`home.taskStatus.${key}`);
  const flat = flatLabel(task.resident?.flat);
  return (
    <Card
      onPress={() => router.push(`/tasks/${task.id}` as never)}
      accessibilityLabel={[task.category, task.description, label].filter(Boolean).join(', ')}
    >
      <View style={styles.row}>
        <View style={styles.flex1}>
          <Text variant="bodyStrong">{task.category}</Text>
          {task.description ? (
            <Text variant="caption" tone="muted" numberOfLines={1}>
              {task.description}
            </Text>
          ) : null}
          {flat ? (
            <Text variant="caption" tone="muted">
              {t('home.flat', { number: flat })}
            </Text>
          ) : null}
        </View>
        <StatusChip tone={statusToTone('task', key)}>{label}</StatusChip>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  band: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderBottomLeftRadius: radiusRoles.panel,
    borderBottomRightRadius: radiusRoles.panel,
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  stack: { gap: 12 },
  stackTight: { gap: 4, marginTop: 4 },
  statRow: { flexDirection: 'row', gap: 12 },
  stat: { flex: 1, borderWidth: 1, gap: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tileIcon: { alignItems: 'center', justifyContent: 'center' },
  centred: { alignItems: 'center' },
  centredText: { textAlign: 'center' },
  start: { alignItems: 'flex-start' },
  fab: { position: 'absolute' },
});
