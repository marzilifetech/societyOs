import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  Text,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import {
  VEHICLES_KEY,
  vehicleIcon,
  vehicleSummary,
  type Vehicle,
} from '../../src/components/vehicles/vehicle';
import { api } from '../../src/lib/api';

const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
const add = () => router.push('/vehicles/add');

/**
 * The resident's vehicles registered with the society. Each Remove names its
 * plate and asks first, in the app rather than an alert. The entry log is
 * gone: nothing records vehicle entries, so it was always empty.
 */
export default function VehiclesScreen() {
  const ds = useDesignSystem();
  const qc = useQueryClient();
  const toast = useToast();
  const [removing, setRemoving] = useState<Vehicle | null>(null);

  const query = useQuery({
    queryKey: VEHICLES_KEY,
    queryFn: () => api.get<Vehicle[]>('/vehicles'),
  });

  const remove = useMutation<unknown, Error, Vehicle>({
    mutationFn: (v) => api.delete(`/vehicles/${v.id}`),
    onSuccess: (_res, v) => toast.show({ tone: 'success', message: `${v.plateNumber} removed.` }),
    onError: (err) =>
      toast.show({ tone: 'danger', message: `Not removed. ${err.message || 'Please try again.'}` }),
    onSettled: () => void qc.invalidateQueries({ queryKey: VEHICLES_KEY }),
  });

  let body;
  if (query.isPending) {
    body = [1, 2].map((i) => <Skeleton key={i} height={96} radius={radiusRoles.card} />);
  } else if (query.isError && !query.data) {
    body = (
      <ErrorState
        body="Your vehicles could not be loaded. Please try again."
        onRetry={() => void query.refetch()}
      />
    );
  } else if (query.data.length === 0) {
    body = (
      <EmptyState
        icon="car-outline"
        title="No vehicles yet"
        body="Add your car or two-wheeler so it is on record with your society."
        action={{ label: 'Add a vehicle', onPress: add }}
      />
    );
  } else {
    body = query.data.map((v) => (
      <Card key={v.id}>
        <View style={styles.row}>
          <View style={[styles.icon, { backgroundColor: ds.colors['band-subtle'] }]}>
            <Ionicons name={vehicleIcon(v.type)} size={22} color={ds.colors['primary-ink']} />
          </View>
          <View style={styles.flex1}>
            <Text variant="headline">{v.plateNumber}</Text>
            <Text variant="body" tone="muted">
              {vehicleSummary(v)}
            </Text>
          </View>
          <Button
            tone="outline"
            size="sm"
            accessibilityLabel={`Remove ${v.plateNumber}`}
            disabled={remove.isPending && remove.variables?.id === v.id}
            onPress={() => setRemoving(v)}
          >
            Remove
          </Button>
        </View>
      </Card>
    ));
  }

  return (
    <Screen
      header={
        <ScreenHeader
          variant="large"
          title="Your vehicles"
          subtitle="Registered with your society."
          onBack={back}
        />
      }
      footer={
        query.data && query.data.length > 0 ? (
          <Button icon="add" tone="secondary" fullWidth onPress={add}>
            Add a vehicle
          </Button>
        ) : undefined
      }
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      {body}
      <ConfirmDialog
        testID="remove-vehicle-dialog"
        visible={!!removing}
        title={removing ? `Remove ${removing.plateNumber}?` : ''}
        body="It will no longer be listed as your vehicle. You can add it again later."
        confirmLabel="Remove"
        cancelLabel="Keep it"
        destructive
        onConfirm={() => {
          if (removing) remove.mutate(removing);
          setRemoving(null);
        }}
        onCancel={() => setRemoving(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: {
    width: 44,
    height: 44,
    borderRadius: radiusRoles.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex1: { flex: 1 },
});
