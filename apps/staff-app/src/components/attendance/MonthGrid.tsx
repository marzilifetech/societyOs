import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { statusToTone, type AttendanceDayStatus } from '@marzi/ui-core';
import { Tappable, Text, useDesignSystem } from '@marzi/ui-native';

import i18nInstance from '../../lib/i18n';
import { localeTag } from '../../lib/locale-tag';

type AttRecord = {
  id: string;
  date: string;
  status?: string;
  isLate?: boolean;
};

type Props = {
  month: number; // 1-12
  year: number;
  records: AttRecord[];
  onTapDay: (date: string, record?: AttRecord) => void;
};

/** The words for each day status; the legend shows them in this order. */
const STATUS_WORD: Record<AttendanceDayStatus, string> = {
  PRESENT: 'duty.legendPresent',
  LATE: 'duty.legendLate',
  HALF_DAY: 'duty.legendHalfDay',
  ABSENT: 'duty.legendAbsent',
  ON_LEAVE: 'duty.legendLeave',
};

const LEGEND = Object.keys(STATUS_WORD) as AttendanceDayStatus[];

function isDayStatus(status: string | undefined): status is AttendanceDayStatus {
  return !!status && status in STATUS_WORD;
}

/** Sunday first; keyed by weekday, since the narrow letters repeat (S, T). */
function weekdayNarrowHeaders(loc: string): { key: string; label: string }[] {
  const fmt = new Intl.DateTimeFormat(loc, { weekday: 'narrow' });
  return Array.from({ length: 7 }, (_, i) => ({
    key: `dow-${i}`,
    label: fmt.format(new Date(2024, 0, 7 + i)),
  }));
}

/**
 * The month's attendance, a day per cell. Each day is a button that names
 * its date and status, so the colour is never the only signal; the colours
 * are the status tones, which follow the scheme for night duty.
 */
export function MonthGrid({ month, year, records, onTapDay }: Props) {
  const { t, i18n } = useTranslation(undefined, { i18n: i18nInstance });
  const ds = useDesignSystem();
  const loc = localeTag(i18n.language);
  const dowLabels = weekdayNarrowHeaders(loc);
  const dayName = new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'long' });
  const recordList = Array.isArray(records) ? records : [];
  const daysInMonth = new Date(year, month, 0).getDate();
  const firstDow = new Date(year, month - 1, 1).getDay(); // 0=Sun
  const cells: { key: string; day: number | null }[] = [];
  for (let i = 0; i < firstDow; i++) cells.push({ key: `blank-${i}`, day: null });
  for (let d = 1; d <= daysInMonth; d++) cells.push({ key: `day-${d}`, day: d });

  const recordByDay: { [day: number]: AttRecord } = {};
  for (const r of recordList) {
    const d = new Date(r.date);
    if (d.getMonth() + 1 === month && d.getFullYear() === year) {
      recordByDay[d.getDate()] = r;
    }
  }

  return (
    <View>
      <View style={styles.weekRow}>
        {dowLabels.map((d) => (
          <View key={d.key} style={styles.weekday}>
            <Text variant="caption" tone="muted" weight={600}>
              {d.label}
            </Text>
          </View>
        ))}
      </View>
      <View style={styles.grid}>
        {cells.map(({ key, day }) => {
          if (day === null) {
            return <View key={key} style={styles.cell} />;
          }
          const rec = recordByDay[day];
          const raw = rec?.isLate ? 'LATE' : rec?.status;
          const status = isDayStatus(raw) ? raw : undefined;
          const tone = status ? ds.tones[statusToTone('attendance', status)] : undefined;
          const date = new Date(year, month - 1, day);
          const label = status
            ? `${dayName.format(date)}, ${t(STATUS_WORD[status])}`
            : dayName.format(date);
          const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          return (
            <View key={key} style={[styles.cell, styles.cellPadding]}>
              <Tappable
                accessibilityRole="button"
                accessibilityLabel={label}
                onPress={() => onTapDay(dateStr, rec)}
                style={[styles.day, { backgroundColor: tone ? tone.surface : ds.colors.muted }]}
              >
                <Text
                  variant="caption"
                  weight={600}
                  style={{ color: tone ? tone.ink : ds.colors['muted-foreground'] }}
                >
                  {day}
                </Text>
              </Tappable>
            </View>
          );
        })}
      </View>
      <View style={styles.legend}>
        {LEGEND.map((status) => {
          const tone = ds.tones[statusToTone('attendance', status)];
          return (
            <View key={status} style={styles.legendItem}>
              <View
                style={[styles.swatch, { backgroundColor: tone.surface, borderColor: tone.border }]}
              />
              <Text variant="caption" tone="muted">
                {t(STATUS_WORD[status])}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  weekRow: { flexDirection: 'row', marginBottom: 8 },
  weekday: { flex: 1, alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, aspectRatio: 1 },
  cellPadding: { padding: 2 },
  day: { flex: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 12, height: 12, borderRadius: 4, borderWidth: 1 },
});
