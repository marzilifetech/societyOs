import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Skeleton,
  StatusChip,
  Text,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { ErrorCard } from '../../src/components/ErrorCard';
import { AppHeader } from '../../src/components/ui/AppHeader';
import { api } from '../../src/lib/api';
import {
  appointmentDay,
  appointmentStatus,
  DOCTOR_APPOINTMENTS_KEY,
  errorText,
  patientLine,
  type DoctorAppointment,
} from '../../src/lib/doctor';
import { getUnwrappedArray } from '../../src/lib/unwrapped-get';

/**
 * Doctor → Appointments: everything from today on, soonest first (the
 * server's order). Marking one complete asks first — it was a native alert
 * whose failure was never shown.
 */
export default function AppointmentsScreen() {
  const ds = useDesignSystem();
  const toast = useToast();
  const qc = useQueryClient();
  const [completing, setCompleting] = useState<DoctorAppointment | null>(null);

  const {
    data: appointments = [],
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: DOCTOR_APPOINTMENTS_KEY,
    queryFn: () => getUnwrappedArray<DoctorAppointment>('/medical/doctor/my-appointments'),
  });

  const complete = useMutation({
    mutationFn: (a: DoctorAppointment) => api.patch(`/medical/appointments/${a.id}/complete`, {}),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: DOCTOR_APPOINTMENTS_KEY });
      toast.show({ tone: 'success', message: 'Appointment completed' });
    },
    onError: (err: unknown) =>
      toast.show({ tone: 'danger', message: `Not marked complete. ${errorText(err)}` }),
  });

  let body;
  if (isLoading) {
    body = (
      <View testID="appointments-loading" style={styles.gap}>
        <Skeleton height={120} radius={radiusRoles.card} />
        <Skeleton height={120} radius={radiusRoles.card} />
      </View>
    );
  } else if (isError) {
    body = <ErrorCard message="Could not load appointments." onRetry={() => void refetch()} />;
  } else if (appointments.length === 0) {
    body = (
      <Card padding="none">
        <EmptyState
          icon="calendar-outline"
          title="No upcoming appointments"
          body="Bookings residents make with you appear here."
        />
      </Card>
    );
  } else {
    body = appointments.map((a) => {
      const status = appointmentStatus(a.status);
      const name = a.resident?.user?.name ?? 'this patient';
      return (
        <Card key={a.id}>
          <View style={styles.between}>
            <View style={[styles.flex1, styles.gapTight]}>
              <Text variant="title3">{patientLine(a)}</Text>
              <Text variant="caption" tone="muted">
                {`${appointmentDay(a.date)} · ${a.timeSlot}`}
              </Text>
            </View>
            <StatusChip tone={status.tone}>{status.label}</StatusChip>
          </View>
          {a.notes ? (
            <Text variant="body" tone="muted" numberOfLines={3} style={styles.notes}>
              {a.notes}
            </Text>
          ) : null}
          {a.status === 'BOOKED' ? (
            <View style={{ marginTop: ds.sizes.sectionGap }}>
              <Button
                tone="outline"
                fullWidth
                icon="checkmark-done-outline"
                disabled={complete.isPending}
                loading={complete.isPending && complete.variables?.id === a.id}
                onPress={() => setCompleting(a)}
                accessibilityLabel={`Mark the appointment with ${name} complete`}
              >
                Mark complete
              </Button>
            </View>
          ) : null}
        </Card>
      );
    });
  }

  return (
    <SafeAreaView edges={['top']} style={[styles.fill, { backgroundColor: ds.colors.background }]}>
      <AppHeader title="Appointments" subtitle="From today on" />
      <ScrollView
        contentContainerStyle={[styles.gap, { padding: ds.sizes.screenPadding }]}
        refreshControl={
          <RefreshControl
            refreshing={isFetching && !isLoading}
            onRefresh={() => void refetch()}
            tintColor={ds.colors['primary-ink']}
            colors={[ds.colors['primary-ink']]}
          />
        }
      >
        {body}
      </ScrollView>
      <ConfirmDialog
        visible={!!completing}
        title="Mark this appointment complete?"
        body={
          completing
            ? `${patientLine(completing)} · ${appointmentDay(completing.date)} · ${completing.timeSlot}`
            : undefined
        }
        confirmLabel="Mark complete"
        testID="complete-dialog"
        onConfirm={() => {
          if (completing) complete.mutate(completing);
          setCompleting(null);
        }}
        onCancel={() => setCompleting(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  gap: { gap: 12 },
  gapTight: { gap: 4 },
  between: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  notes: { marginTop: 8 },
});
