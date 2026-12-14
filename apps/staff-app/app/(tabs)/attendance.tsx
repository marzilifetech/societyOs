import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Banner,
  Button,
  Card,
  ConfirmDialog,
  IconButton,
  Skeleton,
  Tappable,
  Text,
  TextLink,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { DayDetailSheet } from '../../src/components/attendance/DayDetailSheet';
import { DistanceChip } from '../../src/components/attendance/DistanceChip';
import { HoursWorkedCard } from '../../src/components/attendance/HoursWorkedCard';
import { MonthGrid } from '../../src/components/attendance/MonthGrid';
import { AppHeader } from '../../src/components/ui/AppHeader';
import { useAttendance } from '../../src/hooks/useAttendance';
import { exportAttendanceCsv } from '../../src/lib/attendance-export';
import i18nInstance from '../../src/lib/i18n';
import { localeTag } from '../../src/lib/locale-tag';

type DayRecord = Parameters<ComponentProps<typeof MonthGrid>['onTapDay']>[1];

const LOCATION_COPY: Record<string, { title: string; body: string }> = {
  blocked: {
    title: 'Location access is needed to check in',
    body: 'Turn Location on for this app in your phone settings, then try again.',
  },
  permission: {
    title: 'Location access is needed to check in',
    body: 'Check-in confirms you are on society premises.',
  },
  timeout: {
    title: 'Couldn’t confirm your location',
    body: 'No GPS fix yet. Step outside or near a window.',
  },
};
const LOCATION_FALLBACK = {
  title: 'Couldn’t confirm your location',
  body: 'Turn on location services and try again.',
};

export default function AttendanceScreen() {
  const { t } = useTranslation(undefined, { i18n: i18nInstance });
  const ds = useDesignSystem();
  const toast = useToast();
  const today = new Date();
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [year, setYear] = useState(today.getFullYear());
  const [sheetDay, setSheetDay] = useState<string | null>(null);
  const [sheetRecord, setSheetRecord] = useState<DayRecord | null>(null);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [confirmCheckOut, setConfirmCheckOut] = useState(false);
  /** Check-in is the default focus; the calendar is history, opened on request. */
  const [monthCalendarOpen, setMonthCalendarOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const {
    todayRecord,
    todayPending,
    history,
    historyLoading,
    distance,
    insideGeofence,
    locationIssue,
    refreshPosition,
    checkedIn,
    checkedOut,
    checkIn,
    checkOut,
    isCheckingIn,
    isCheckingOut,
    notice,
    dismissNotice,
  } = useAttendance(month, year, monthCalendarOpen);

  const prevMonth = () => {
    if (month === 1) {
      setMonth(12);
      setYear((y) => y - 1);
    } else setMonth((m) => m - 1);
  };
  const nextMonth = () => {
    if (month === 12) {
      setMonth(1);
      setYear((y) => y + 1);
    } else setMonth((m) => m + 1);
  };

  const loc = localeTag(i18nInstance.language);
  const monthLabel = new Date(year, month - 1).toLocaleDateString(loc, {
    month: 'long',
    year: 'numeric',
  });
  const todayDateStr = today.toLocaleDateString(loc, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const clock = (iso?: string | null) =>
    iso ? new Date(iso).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' }) : '--:--';

  /** The month on screen, as a .csv file the staff member keeps or sends. */
  const onExport = async () => {
    setExporting(true);
    try {
      const result = await exportAttendanceCsv({ month, year, records: history });
      if (result.saved) {
        toast.show({ tone: 'success', message: t('duty.exportSaved', { file: result.fileName }) });
      }
    } catch (err) {
      console.warn('[attendance] CSV export failed', err);
      toast.show({ tone: 'danger', message: t('duty.exportFailed') });
    } finally {
      setExporting(false);
    }
  };

  const onTapDay = (date: string, record?: DayRecord) => {
    setSheetDay(date);
    setSheetRecord(record ?? null);
    setSheetVisible(true);
  };

  const location = locationIssue ? (LOCATION_COPY[locationIssue] ?? LOCATION_FALLBACK) : null;
  const canCheckIn = insideGeofence && !locationIssue;

  return (
    <SafeAreaView
      testID="staff-attendance"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <AppHeader
        title={t('tabs.duty')}
        showBack={false}
        right={
          <Button
            size="sm"
            tone="inverse"
            onPress={() => router.push('/attendance/shifts' as never)}
          >
            {t('duty.shifts')}
          </Button>
        }
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ padding: ds.sizes.screenPadding, gap: ds.sizes.sectionGap }}
      >
        {/* Today: always the first thing, never behind the calendar. */}
        {todayPending ? (
          <Skeleton height={180} radius={radiusRoles.card} />
        ) : (
          <Card>
            <View style={styles.gap}>
              <Text variant="headline" accessibilityRole="header">
                {t('duty.todayLine', { date: todayDateStr })}
              </Text>

              <View style={styles.row}>
                <TimeBlock
                  label={t('duty.checkIn')}
                  time={clock(todayRecord?.checkIn)}
                  note={todayRecord?.isLate ? t('duty.late') : undefined}
                />
                <TimeBlock
                  label={t('duty.checkOut')}
                  time={clock(todayRecord?.checkOut)}
                  note={todayRecord?.isEarlyDeparture ? t('duty.earlyDeparture') : undefined}
                />
              </View>

              {/* What stopped (or followed) the last check-in or check-out,
                  beside the button that caused it, until dismissed or the
                  next attempt. */}
              {notice ? <Banner {...notice} onDismiss={dismissNotice} /> : null}

              {!checkedIn ? (
                <View style={styles.gap}>
                  {/* A disabled button with no reason reads as a broken app:
                      when the geofence cannot be checked, say why and give
                      the one action that fixes it. */}
                  {location ? (
                    <Banner
                      tone="warning"
                      title={location.title}
                      body={location.body}
                      action={{ label: 'Try again', onPress: refreshPosition }}
                    />
                  ) : (
                    <DistanceChip meters={distance} inside={insideGeofence} />
                  )}
                  <Button
                    size="lg"
                    fullWidth
                    icon="log-in-outline"
                    tone={canCheckIn ? 'primary' : 'outline'}
                    onPress={checkIn}
                    loading={isCheckingIn}
                  >
                    {t('duty.markCheckIn')}
                  </Button>
                  {todayRecord?.isLate ? (
                    <View style={styles.centred}>
                      <TextLink onPress={() => router.push('/attendance/late-reason' as never)}>
                        {t('duty.submitLateReason')}
                      </TextLink>
                    </View>
                  ) : null}
                </View>
              ) : null}

              {checkedIn && !checkedOut ? (
                <Button
                  size="lg"
                  fullWidth
                  tone="destructive"
                  icon="log-out-outline"
                  onPress={() => setConfirmCheckOut(true)}
                  loading={isCheckingOut}
                >
                  {t('duty.markCheckOut')}
                </Button>
              ) : null}

              {checkedIn && checkedOut ? (
                <Banner tone="success" title={t('duty.attendanceMarked')} />
              ) : null}
              {todayRecord?.isEarlyDeparture && !todayRecord.earlyReason ? (
                <View style={styles.centred}>
                  <TextLink onPress={() => router.push('/attendance/early-reason' as never)}>
                    {t('duty.submitEarlyReason')}
                  </TextLink>
                </View>
              ) : null}
            </View>
          </Card>
        )}

        {/* History, on request: opening it is what fetches the month. */}
        <Tappable
          onPress={() => setMonthCalendarOpen((o) => !o)}
          accessibilityRole="button"
          accessibilityLabel={t('duty.monthlyCalendar')}
          accessibilityState={{ expanded: monthCalendarOpen }}
          style={[
            styles.disclosure,
            {
              backgroundColor: ds.colors.card,
              borderColor: ds.colors['card-border'],
              borderRadius: radiusRoles.card,
              paddingHorizontal: ds.sizes.cardPadding,
              minHeight: ds.sizes.listRowMinHeight,
            },
          ]}
        >
          <Text variant="bodyStrong">{t('duty.monthlyCalendar')}</Text>
          <Ionicons
            name={monthCalendarOpen ? 'chevron-up' : 'chevron-down'}
            size={ds.sizes.iconMd}
            color={ds.colors['muted-foreground']}
          />
        </Tappable>

        {monthCalendarOpen ? (
          <View style={styles.gap}>
            <HoursWorkedCard />
            <View style={styles.between}>
              <IconButton
                icon="chevron-back"
                accessibilityLabel="Previous month"
                onPress={prevMonth}
              />
              <Text variant="headline" accessibilityLiveRegion="polite">
                {monthLabel}
              </Text>
              <IconButton
                icon="chevron-forward"
                accessibilityLabel="Next month"
                onPress={nextMonth}
              />
            </View>
            {historyLoading ? (
              <Skeleton height={260} radius={radiusRoles.card} />
            ) : (
              <Card>
                <MonthGrid month={month} year={year} records={history} onTapDay={onTapDay} />
              </Card>
            )}
            {!historyLoading && history.length > 0 ? (
              <Button
                fullWidth
                tone="outline"
                icon="download-outline"
                loading={exporting}
                onPress={() => void onExport()}
              >
                {t('duty.exportCsv')}
              </Button>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      <DayDetailSheet
        visible={sheetVisible}
        date={sheetDay}
        record={sheetRecord}
        onClose={() => setSheetVisible(false)}
      />

      <ConfirmDialog
        visible={confirmCheckOut}
        title={t('duty.checkOutTitle')}
        body={t('duty.checkOutConfirm')}
        confirmLabel={t('duty.checkOut')}
        cancelLabel={t('common.cancel')}
        destructive
        onConfirm={() => {
          setConfirmCheckOut(false);
          checkOut();
        }}
        onCancel={() => setConfirmCheckOut(false)}
      />
    </SafeAreaView>
  );
}

function TimeBlock({ label, time, note }: { label: string; time: string; note?: string }) {
  const ds = useDesignSystem();
  return (
    <View
      accessible
      accessibilityLabel={[label, time === '--:--' ? 'not yet' : time, note]
        .filter(Boolean)
        .join(', ')}
      style={[
        styles.timeBlock,
        { backgroundColor: ds.colors.muted, borderRadius: radiusRoles.control },
      ]}
    >
      <Text variant="caption" tone="muted">
        {label}
      </Text>
      <Text variant="title3" style={styles.tabular}>
        {time}
      </Text>
      {note ? (
        <Text variant="caption" style={{ color: ds.tones.warning.ink }}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  gap: { gap: 12 },
  row: { flexDirection: 'row', gap: 12 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  centred: { alignItems: 'center' },
  disclosure: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: StyleSheet.hairlineWidth,
  },
  timeBlock: { flex: 1, padding: 12, gap: 2 },
  tabular: { fontVariant: ['tabular-nums'] },
});
