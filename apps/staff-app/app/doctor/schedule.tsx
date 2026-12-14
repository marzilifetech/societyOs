import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Banner,
  Button,
  Card,
  IconButton,
  Skeleton,
  Tappable,
  Text,
  TextField,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { ErrorCard } from '../../src/components/ErrorCard';
import { AppHeader } from '../../src/components/ui/AppHeader';
import { api } from '../../src/lib/api';
import {
  DOCTOR_DAYS,
  DOCTOR_ME_KEY,
  errorText,
  isTimeSlot,
  type DoctorMe,
} from '../../src/lib/doctor';
import { getUnwrapped } from '../../src/lib/unwrapped-get';

/**
 * Doctor → My schedule: the days and time slots residents can book.
 *
 * The form is drawn only once the doctor's own record has loaded, and starts
 * from it. It used to seed its state on the first render — while still
 * loading, from the wrong endpoint — so it always opened empty, and one Save
 * wiped the real schedule.
 */
export default function ScheduleScreen() {
  const ds = useDesignSystem();
  const me = useQuery({
    queryKey: DOCTOR_ME_KEY,
    queryFn: () => getUnwrapped<DoctorMe>('/medical/doctor/me'),
  });

  let body;
  if (me.isLoading) {
    body = (
      <View testID="schedule-loading" style={styles.gap}>
        <Skeleton height={140} radius={radiusRoles.card} />
        <Skeleton height={200} radius={radiusRoles.card} />
      </View>
    );
  } else if (me.isError || !me.data) {
    body = <ErrorCard message="Could not load your schedule." onRetry={() => void me.refetch()} />;
  } else {
    body = <ScheduleForm initial={me.data} />;
  }

  return (
    <SafeAreaView edges={['top']} style={[styles.fill, { backgroundColor: ds.colors.background }]}>
      <AppHeader title="My schedule" subtitle="When residents can book you" />
      <ScrollView
        contentContainerStyle={[styles.gap, { padding: ds.sizes.screenPadding }]}
        keyboardShouldPersistTaps="handled"
      >
        {body}
      </ScrollView>
    </SafeAreaView>
  );
}

function ScheduleForm({ initial }: { initial: DoctorMe }) {
  const ds = useDesignSystem();
  const toast = useToast();
  const qc = useQueryClient();
  const [days, setDays] = useState<string[]>(() =>
    DOCTOR_DAYS.filter((d) => initial.availableDays.includes(d)),
  );
  const [slots, setSlots] = useState<string[]>(() => [...initial.timeSlots].sort());
  const [newSlot, setNewSlot] = useState('');
  const [slotError, setSlotError] = useState<string | undefined>();
  const [saveError, setSaveError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () =>
      api.post('/medical/doctor/slots', {
        availableDays: DOCTOR_DAYS.filter((d) => days.includes(d)),
        timeSlots: [...slots].sort(),
      }),
    onSuccess: () => {
      setSaveError(null);
      void qc.invalidateQueries({ queryKey: DOCTOR_ME_KEY });
      toast.show({ tone: 'success', message: 'Schedule saved' });
    },
    onError: (err: unknown) => setSaveError(errorText(err)),
  });

  const toggleDay = (day: string) =>
    setDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));

  const addSlot = () => {
    const slot = newSlot.trim();
    if (!isTimeSlot(slot)) {
      setSlotError('Use 24-hour time, like 09:00 or 14:30.');
      return;
    }
    setSlotError(undefined);
    setSlots((prev) => (prev.includes(slot) ? prev : [...prev, slot].sort()));
    setNewSlot('');
  };

  return (
    <>
      <Card>
        <Text variant="overline" tone="muted" accessibilityRole="header">
          Days you see patients
        </Text>
        <View style={[styles.days, { marginTop: ds.sizes.sectionGap }]}>
          {DOCTOR_DAYS.map((day) => {
            const on = days.includes(day);
            return (
              <Tappable
                key={day}
                onPress={() => toggleDay(day)}
                accessibilityRole="checkbox"
                accessibilityLabel={day}
                accessibilityState={{ checked: on }}
                style={[
                  styles.day,
                  {
                    minHeight: ds.sizes.touchTarget,
                    minWidth: ds.sizes.touchTarget,
                    borderRadius: radiusRoles.control,
                    backgroundColor: on ? ds.colors.primary : ds.colors.card,
                    borderColor: on ? ds.colors.primary : ds.colors['card-border'],
                  },
                ]}
              >
                <Text
                  variant="bodyStrong"
                  style={{ color: on ? ds.colors['primary-foreground'] : ds.colors.foreground }}
                >
                  {day}
                </Text>
              </Tappable>
            );
          })}
        </View>
      </Card>

      <Card>
        <Text variant="overline" tone="muted" accessibilityRole="header">
          Time slots
        </Text>
        <View style={[styles.addRow, { marginTop: ds.sizes.sectionGap }]}>
          <View style={styles.flex1}>
            <TextField
              label="New time slot"
              value={newSlot}
              onChangeText={(v) => {
                setNewSlot(v);
                setSlotError(undefined);
              }}
              placeholder="09:00"
              hint={slotError ? undefined : '24-hour time'}
              error={slotError}
              maxLength={5}
            />
          </View>
          <IconButton icon="add" accessibilityLabel="Add time slot" onPress={addSlot} />
        </View>
        {slots.length === 0 ? (
          <Text variant="body" tone="muted" style={{ marginTop: ds.sizes.sectionGap }}>
            No time slots yet. Add the times residents can book.
          </Text>
        ) : (
          <View style={{ marginTop: ds.sizes.sectionGap }}>
            {slots.map((slot) => (
              <View key={slot} style={styles.slotRow}>
                <Text variant="body" style={styles.flex1}>
                  {slot}
                </Text>
                <IconButton
                  icon="close-circle-outline"
                  accessibilityLabel={`Remove ${slot}`}
                  onPress={() => setSlots((prev) => prev.filter((s) => s !== slot))}
                />
              </View>
            ))}
          </View>
        )}
      </Card>

      {saveError ? <Banner tone="danger" title="Schedule not saved" body={saveError} /> : null}
      <Button size="lg" fullWidth loading={save.isPending} onPress={() => save.mutate()}>
        Save schedule
      </Button>
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  gap: { gap: 12 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  day: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderWidth: 1,
  },
  addRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  slotRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
