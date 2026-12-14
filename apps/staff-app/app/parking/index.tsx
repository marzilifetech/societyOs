import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Banner,
  BottomSheet,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Skeleton,
  Text,
  TextField,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { ErrorCard } from '../../src/components/ErrorCard';
import { AppHeader } from '../../src/components/ui/AppHeader';
import { api } from '../../src/lib/api';
import { elapsedWords } from '../../src/lib/elapsed';
import { getUnwrapped, getUnwrappedArray } from '../../src/lib/unwrapped-get';
import { isPlausiblePlate, normalisePlate } from '../../src/lib/vehicle-plate';

/**
 * Guest parking at the gate (BRD §3.1.1): visitor cars inside, logging one in
 * (a free visitor bay is assigned by the server), letting one out.
 */

type GuestCar = {
  id: string;
  vehiclePlate: string;
  visitorName?: string | null;
  flatLabel?: string | null;
  slot?: { id: string; slotNumber: string } | null;
  entryAt?: string | null;
};

type Availability = { total: number; available: number };

const CARS_KEY = ['staff-guest-parking'] as const;

const reason = (err: unknown, fallback = 'Please try again.') =>
  err instanceof Error && err.message ? err.message : fallback;

function whoLine(car: GuestCar): string | null {
  const flat = car.flatLabel ? `Flat ${car.flatLabel}` : null;
  if (car.visitorName && flat) return `${car.visitorName} · ${flat}`;
  return car.visitorName || flat;
}

function bayLine(car: GuestCar): string {
  const bay = car.slot ? `Bay ${car.slot.slotNumber}` : 'No bay';
  const since = elapsedWords(car.entryAt);
  return `${bay} · ${since ? `Parked ${since}` : 'Just parked'}`;
}

export default function GuestParkingScreen() {
  const ds = useDesignSystem();
  const toast = useToast();
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [leaving, setLeaving] = useState<GuestCar | null>(null);
  const [plate, setPlate] = useState('');
  const [visitor, setVisitor] = useState('');
  const [flat, setFlat] = useState('');

  const {
    data: cars = [],
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: CARS_KEY,
    queryFn: () => getUnwrappedArray<GuestCar>('/parking/admin/guest?active=true'),
    refetchInterval: 60_000,
  });
  const { data: bays } = useQuery({
    queryKey: ['parking-availability'],
    queryFn: () => getUnwrapped<Availability>('/parking/availability'),
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: CARS_KEY });
    void qc.invalidateQueries({ queryKey: ['parking-availability'] });
  };

  const normalised = normalisePlate(plate);
  const logIn = useMutation({
    mutationFn: () =>
      api.post('/parking/admin/guest', {
        vehiclePlate: normalised,
        visitorName: visitor.trim() || undefined,
        flatLabel: flat.trim().toUpperCase() || undefined,
      }),
    onSuccess: () => {
      refresh();
      toast.show({ message: `${normalised} logged in`, tone: 'success' });
      setAdding(false);
      setPlate('');
      setVisitor('');
      setFlat('');
    },
  });

  const exit = useMutation({
    mutationFn: (car: GuestCar) => api.patch(`/parking/admin/guest/${car.id}/exit`, {}),
    onSuccess: (_res, car) => {
      qc.setQueryData<GuestCar[]>(CARS_KEY, (old) => old?.filter((c) => c.id !== car.id));
      refresh();
      toast.show({ message: `${car.vehiclePlate} has left`, tone: 'success' });
    },
    onError: (err: unknown, car) =>
      toast.show({
        message: `Could not mark ${car.vehiclePlate} as exited. ${reason(err)}`,
        tone: 'danger',
      }),
  });

  let body;
  if (isLoading) {
    body = (
      <View testID="parking-loading" style={styles.gap}>
        <Skeleton height={96} radius={radiusRoles.card} />
        <Skeleton height={96} radius={radiusRoles.card} />
      </View>
    );
  } else if (isError) {
    body = <ErrorCard message="Could not load guest parking." onRetry={() => void refetch()} />;
  } else if (cars.length === 0) {
    body = (
      <Card padding="none">
        <EmptyState
          icon="car-outline"
          title="No guest cars inside"
          body="Cars you log in at the gate appear here until they leave."
        />
      </Card>
    );
  } else {
    body = cars.map((car) => {
      const who = whoLine(car);
      return (
        <Card key={car.id}>
          <View style={styles.gapTight}>
            <Text variant="title3" style={styles.plate}>
              {car.vehiclePlate}
            </Text>
            {who ? (
              <Text variant="body" tone="muted">
                {who}
              </Text>
            ) : null}
            <Text variant="caption" tone="muted">
              {bayLine(car)}
            </Text>
          </View>
          <View style={{ marginTop: ds.sizes.sectionGap }}>
            <Button
              tone="outline"
              fullWidth
              icon="exit-outline"
              disabled={exit.isPending}
              loading={exit.isPending && exit.variables?.id === car.id}
              onPress={() => setLeaving(car)}
              accessibilityLabel={`Mark ${car.vehiclePlate} as exited`}
            >
              Exited
            </Button>
          </View>
        </Card>
      );
    });
  }

  const plateTooShort = plate.trim().length > 0 && !isPlausiblePlate(normalised);

  return (
    <SafeAreaView
      testID="staff-guest-parking"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader
        title="Guest parking"
        subtitle={bays ? `${bays.available} of ${bays.total} visitor bays free` : 'Visitor cars'}
        right={
          <Button size="sm" tone="inverse" icon="add" onPress={() => setAdding(true)}>
            Log a car
          </Button>
        }
      />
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

      <BottomSheet
        visible={adding}
        title="Log a car in"
        onClose={() => setAdding(false)}
        testID="log-car-sheet"
      >
        <View style={styles.gap}>
          {logIn.isError ? (
            <Banner
              tone="danger"
              title="Car not logged"
              body={reason(logIn.error, 'Please try again.')}
            />
          ) : null}
          <TextField
            label="Vehicle number"
            value={plate}
            onChangeText={setPlate}
            placeholder="KA 01 AB 1234"
            maxLength={16}
            hint="Spaces and dashes are fine."
            error={plateTooShort ? 'At least four letters and numbers.' : undefined}
          />
          <TextField
            label="Visitor name (optional)"
            value={visitor}
            onChangeText={setVisitor}
            placeholder="Who is driving"
            maxLength={120}
          />
          <TextField
            label="Flat (optional)"
            value={flat}
            onChangeText={setFlat}
            placeholder="e.g. A-302"
            maxLength={40}
          />
          <Text variant="caption" tone="muted">
            A free visitor bay is given automatically.
          </Text>
          <Button
            size="lg"
            fullWidth
            icon="car-outline"
            disabled={!isPlausiblePlate(normalised) || logIn.isPending}
            loading={logIn.isPending}
            onPress={() => logIn.mutate()}
          >
            Log car in
          </Button>
        </View>
      </BottomSheet>

      <ConfirmDialog
        visible={!!leaving}
        title="Has this car left?"
        body={
          leaving ? `${leaving.vehiclePlate} is marked exited and its bay is freed.` : undefined
        }
        confirmLabel="Exited"
        testID="exit-dialog"
        onConfirm={() => {
          if (leaving) exit.mutate(leaving);
          setLeaving(null);
        }}
        onCancel={() => setLeaving(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  gap: { gap: 12 },
  gapTight: { gap: 4 },
  plate: { letterSpacing: 1 },
});
