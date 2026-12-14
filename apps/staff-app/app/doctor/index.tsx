import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Fragment } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Card,
  Divider,
  EmptyState,
  ListRow,
  Skeleton,
  StatusChip,
  SwitchRow,
  Text,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { ErrorCard } from '../../src/components/ErrorCard';
import { AppHeader } from '../../src/components/ui/AppHeader';
import { api } from '../../src/lib/api';
import {
  appointmentStatus,
  DOCTOR_APPOINTMENTS_KEY,
  DOCTOR_ME_KEY,
  errorText,
  isTodayInIndia,
  patientLine,
  type DoctorAppointment,
  type DoctorMe,
} from '../../src/lib/doctor';
import { getUnwrapped, getUnwrappedArray } from '../../src/lib/unwrapped-get';

const LINKS = [
  { label: 'All appointments', href: '/doctor/appointments' },
  { label: 'My schedule', href: '/doctor/schedule' },
];

/**
 * Doctor portal home (BRD §3.2.5): whether residents can book, and who is
 * coming today. Availability reads the doctor's own record — it read the
 * list of every available doctor, so the switch always showed "off".
 */
export default function DoctorHome() {
  const ds = useDesignSystem();
  const toast = useToast();
  const qc = useQueryClient();

  const me = useQuery({
    queryKey: DOCTOR_ME_KEY,
    queryFn: () => getUnwrapped<DoctorMe>('/medical/doctor/me'),
  });
  const appointments = useQuery({
    queryKey: DOCTOR_APPOINTMENTS_KEY,
    queryFn: () => getUnwrappedArray<DoctorAppointment>('/medical/doctor/my-appointments'),
  });

  const toggle = useMutation({
    mutationFn: () => api.patch('/medical/doctor/availability', {}),
    onSuccess: () => {
      qc.setQueryData<DoctorMe>(DOCTOR_ME_KEY, (old) =>
        old ? { ...old, isAvailable: !old.isAvailable } : old,
      );
      void qc.invalidateQueries({ queryKey: DOCTOR_ME_KEY });
    },
    onError: (err: unknown) =>
      toast.show({ tone: 'danger', message: `Availability not changed. ${errorText(err)}` }),
  });

  const refetch = () => {
    void me.refetch();
    void appointments.refetch();
  };

  let body;
  if (me.isLoading || appointments.isLoading) {
    body = (
      <View testID="doctor-loading" style={styles.gap}>
        <Skeleton height={88} radius={radiusRoles.card} />
        <Skeleton height={160} radius={radiusRoles.card} />
      </View>
    );
  } else if (me.isError || appointments.isError || !me.data) {
    body = <ErrorCard message="Could not load your portal." onRetry={refetch} />;
  } else {
    const today = (appointments.data ?? []).filter((a) => isTodayInIndia(a.date));
    body = (
      <>
        <Card padding="none">
          <SwitchRow
            label="Taking bookings"
            description={
              me.data.isAvailable
                ? 'Residents can book you.'
                : 'Residents can’t book you right now.'
            }
            value={me.data.isAvailable}
            onValueChange={() => toggle.mutate()}
            disabled={toggle.isPending}
          />
        </Card>

        <Text variant="overline" tone="muted" accessibilityRole="header">
          {`Today · ${today.length} ${today.length === 1 ? 'appointment' : 'appointments'}`}
        </Text>
        {today.length === 0 ? (
          <Card padding="none">
            <EmptyState
              icon="calendar-outline"
              title="No appointments today"
              body="Today’s bookings appear here."
            />
          </Card>
        ) : (
          today.map((a) => {
            const status = appointmentStatus(a.status);
            return (
              <Card key={a.id}>
                <View style={styles.between}>
                  <View style={[styles.flex1, styles.gapTight]}>
                    <Text variant="bodyStrong">{patientLine(a)}</Text>
                    <Text variant="caption" tone="muted">
                      {a.timeSlot}
                    </Text>
                  </View>
                  <StatusChip tone={status.tone}>{status.label}</StatusChip>
                </View>
              </Card>
            );
          })
        )}

        <Card padding="none">
          {LINKS.map((link, i) => (
            <Fragment key={link.href}>
              {i > 0 ? <Divider /> : null}
              <ListRow
                title={link.label}
                trailing="chevron"
                onPress={() => router.push(link.href as never)}
              />
            </Fragment>
          ))}
        </Card>
      </>
    );
  }

  return (
    <SafeAreaView edges={['top']} style={[styles.fill, { backgroundColor: ds.colors.background }]}>
      <AppHeader
        title="Doctor portal"
        subtitle={me.data?.name ?? 'Appointments and availability'}
      />
      <ScrollView
        contentContainerStyle={[styles.gap, { padding: ds.sizes.screenPadding }]}
        refreshControl={
          <RefreshControl
            refreshing={(me.isFetching || appointments.isFetching) && !me.isLoading}
            onRefresh={refetch}
            tintColor={ds.colors['primary-ink']}
            colors={[ds.colors['primary-ink']]}
          />
        }
      >
        {body}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  gap: { gap: 12 },
  gapTight: { gap: 4 },
  between: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
