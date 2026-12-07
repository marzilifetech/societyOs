import { useTranslation } from 'react-i18next';
import { Image, StyleSheet, View } from 'react-native';

import { BottomSheet, Text } from '@marzi/ui-native';

import i18nInstance from '../../lib/i18n';
import { localeTag } from '../../lib/locale-tag';

type DayRecord = {
  checkIn?: string;
  checkOut?: string;
  checkInLat?: number;
  checkInLng?: number;
  overtimeMinutes?: number;
  isLate?: boolean;
  lateReason?: string;
  photoUrl?: string;
};

type Props = {
  visible: boolean;
  onClose: () => void;
  date: string | null;
  record?: DayRecord | null;
};

/** One day of attendance: check-in and out, and what else was recorded. */
export function DayDetailSheet({ visible, onClose, date, record }: Props) {
  const { t, i18n } = useTranslation(undefined, { i18n: i18nInstance });
  const loc = localeTag(i18n.language);
  const time = (iso?: string) =>
    iso ? new Date(iso).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' }) : '--:--';
  const title = date
    ? new Date(date).toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' })
    : t('duty.dayFallback');

  return (
    <BottomSheet visible={visible} title={title} onClose={onClose} closeLabel={t('common.close')}>
      {!record ? (
        <Text variant="body" tone="muted">
          {t('duty.noRecordForDay')}
        </Text>
      ) : (
        <View style={styles.rows}>
          <Row label={t('duty.checkIn')} value={time(record.checkIn)} />
          <Row label={t('duty.checkOut')} value={time(record.checkOut)} />
          {record.checkInLat != null ? (
            <Row
              label={t('duty.geo')}
              value={`${record.checkInLat.toFixed(4)}, ${record.checkInLng?.toFixed(4)}`}
            />
          ) : null}
          {record.overtimeMinutes ? (
            <Row
              label={t('duty.overtime')}
              value={t('duty.overtimeMin', { count: record.overtimeMinutes })}
            />
          ) : null}
          {record.isLate && record.lateReason ? (
            <Row label={t('duty.lateReason')} value={record.lateReason} />
          ) : null}
          {record.photoUrl ? (
            <View style={styles.photo}>
              <Text variant="caption" tone="muted">
                {t('duty.checkInPhoto')}
              </Text>
              <Image
                source={{ uri: record.photoUrl }}
                accessibilityLabel={t('duty.checkInPhoto')}
                style={styles.photoImage}
              />
            </View>
          ) : null}
        </View>
      )}
    </BottomSheet>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text variant="body" tone="muted">
        {label}
      </Text>
      <Text variant="bodyStrong" style={styles.value}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  rows: { gap: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  value: { flexShrink: 1, textAlign: 'right' },
  photo: { gap: 4 },
  photoImage: { width: 120, height: 120, borderRadius: 12 },
});
