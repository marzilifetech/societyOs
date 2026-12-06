import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import type { StatusTone } from '@marzi/ui-core';
import { Card, Text, useDesignSystem } from '@marzi/ui-native';

import type { AttendanceStatus } from '../../utils/attendance';

type IoniconName = keyof typeof Ionicons.glyphMap;

/** Each mark has a word, a tone and a shape, so colour is never the only cue. */
const MARK: Record<
  AttendanceStatus,
  { word: string; label: string; tone: StatusTone; icon: IoniconName }
> = {
  PRESENT: { word: 'present', label: 'Present', tone: 'success', icon: 'checkmark' },
  ABSENT: { word: 'absent', label: 'Absent', tone: 'danger', icon: 'close' },
  HALF_DAY: { word: 'half day', label: 'Half day', tone: 'warning', icon: 'contrast-outline' },
  HOLIDAY: { word: 'holiday', label: 'Holiday', tone: 'neutral', icon: 'sunny-outline' },
};

const ORDER: AttendanceStatus[] = ['PRESENT', 'HALF_DAY', 'ABSENT', 'HOLIDAY'];

/**
 * This month's attendance for one helper: a count per mark in words, then a
 * day grid where every day says what it was. It used to be coloured dots
 * only, which a screen reader skipped and colour-blind eyes could not read.
 */
export function AttendanceMonth({
  attendance,
  now = new Date(),
}: {
  /** YYYY-MM-DD → status. */
  attendance: Record<string, AttendanceStatus>;
  now?: Date;
}) {
  const ds = useDesignSystem();
  const year = now.getFullYear();
  const month = now.getMonth();
  const monthName = now.toLocaleString('en-IN', { month: 'long' });
  const prefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const counts: Record<AttendanceStatus, number> = {
    PRESENT: 0,
    ABSENT: 0,
    HALF_DAY: 0,
    HOLIDAY: 0,
  };
  for (const [date, status] of Object.entries(attendance)) {
    if (date.startsWith(prefix)) counts[status] += 1;
  }

  return (
    <Card>
      <View style={styles.gap}>
        <Text variant="headline">
          {now.toLocaleString('en-IN', { month: 'long', year: 'numeric' })}
        </Text>

        <View style={styles.legend}>
          {ORDER.filter((s) => s === 'PRESENT' || s === 'ABSENT' || counts[s] > 0).map((s) => (
            <View key={s} style={styles.legendItem}>
              <Ionicons name={MARK[s].icon} size={16} color={ds.tones[MARK[s].tone].ink} />
              <Text variant="label">{`${MARK[s].label}: ${counts[s]}`}</Text>
            </View>
          ))}
        </View>

        <View style={styles.grid}>
          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
            const status = attendance[`${prefix}${String(day).padStart(2, '0')}`];
            const mark = status ? MARK[status] : null;
            const tone = mark ? ds.tones[mark.tone] : null;
            return (
              <View
                key={day}
                accessible
                accessibilityLabel={`${day} ${monthName}, ${mark ? mark.word : 'not marked'}`}
                style={styles.cell}
              >
                <View
                  style={[
                    styles.day,
                    {
                      backgroundColor: tone?.surface,
                      borderColor: tone ? tone.border : ds.colors.border,
                    },
                  ]}
                >
                  <Text
                    variant="caption"
                    style={{ color: tone ? tone.ink : ds.colors['muted-foreground'] }}
                  >
                    {day}
                  </Text>
                  {mark ? <Ionicons name={mark.icon} size={10} color={tone?.ink} /> : null}
                </View>
              </View>
            );
          })}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 6 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 },
  cell: { width: `${100 / 7}%`, alignItems: 'center' },
  day: {
    width: 38,
    height: 44,
    borderRadius: radiusRoles.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
