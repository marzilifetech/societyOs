import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { formatWhen } from '@marzi/ui-core';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  Stack,
  StatusChip,
  Text,
  useDesignSystem,
} from '@marzi/ui-native';

import {
  GUESTS_KEY,
  guestStatus,
  SLOTS_KEY,
  slotKind,
  type GuestCar,
  type ParkingSlot,
} from '../../src/components/parking/parking';
import { api } from '../../src/lib/api';

const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
const tellGate = () => router.push('/parking/guest');
const GUESTS_SHOWN = 10;

/**
 * Your parking slot, and guests' cars you have told the gate about. Your own
 * slot has no "Available" or "Occupied": that is tracked only for visitor
 * slots, so it always read "Available".
 */
export default function ParkingScreen() {
  const ds = useDesignSystem();
  const slots = useQuery({
    queryKey: SLOTS_KEY,
    queryFn: () => api.get<ParkingSlot[]>('/parking/my'),
  });
  const guests = useQuery({
    queryKey: GUESTS_KEY,
    queryFn: () => api.get<GuestCar[]>('/parking/guest-history'),
  });

  let slotBody;
  if (slots.isPending) {
    slotBody = <Skeleton height={80} radius={radiusRoles.card} />;
  } else if (slots.isError && !slots.data) {
    slotBody = (
      <ErrorState
        body="Your parking slot could not be loaded. Please try again."
        onRetry={() => void slots.refetch()}
      />
    );
  } else if (slots.data.length === 0) {
    slotBody = (
      <EmptyState
        icon="car-outline"
        title="No parking slot is allotted to your home"
        body="Ask the society office if you should have one."
      />
    );
  } else {
    slotBody = slots.data.map((s) => (
      <Card key={s.id} padding="lg">
        <View style={styles.row}>
          <View
            style={[
              styles.icon,
              {
                width: ds.sizes.touchTarget,
                height: ds.sizes.touchTarget,
                backgroundColor: ds.colors.band,
              },
            ]}
          >
            <Ionicons name="car" size={ds.sizes.iconMd} color={ds.colors['primary-ink']} />
          </View>
          <View style={styles.text}>
            <Text variant="headline">{`Slot ${s.slotNumber}`}</Text>
            <Text variant="caption" tone="muted">
              {slotKind(s.type)}
            </Text>
          </View>
        </View>
      </Card>
    ));
  }

  let guestBody;
  if (guests.isPending) {
    guestBody = <Skeleton height={72} radius={radiusRoles.card} />;
  } else if (guests.isError && !guests.data) {
    guestBody = (
      <ErrorState
        body="Your guests’ cars could not be loaded. Please try again."
        onRetry={() => void guests.refetch()}
      />
    );
  } else if (guests.data.length === 0) {
    guestBody = (
      <Text variant="body" tone="muted">
        None yet. When a guest is coming by car, tell the gate so security lets them in.
      </Text>
    );
  } else {
    guestBody = (
      <Stack gap="sm" testID="guest-parking">
        {guests.data.slice(0, GUESTS_SHOWN).map((g) => {
          const status = guestStatus(g.status);
          const who = g.visitorName && g.visitorName !== 'Guest' ? g.visitorName : null;
          return (
            <Card key={g.id}>
              <Stack gap="xs">
                <View style={styles.head}>
                  <Text variant="bodyStrong" style={styles.text}>
                    {g.vehiclePlate || 'No plate given'}
                  </Text>
                  <StatusChip tone={status.tone}>{status.label}</StatusChip>
                </View>
                <Text variant="caption" tone="muted">
                  {[who, formatWhen(new Date(g.createdAt))].filter(Boolean).join(' · ')}
                </Text>
              </Stack>
            </Card>
          );
        })}
      </Stack>
    );
  }

  return (
    <Screen
      header={
        <ScreenHeader
          variant="large"
          title="Parking"
          subtitle="Your slot, and guests’ cars."
          onBack={back}
        />
      }
      footer={
        <Button icon="car-outline" tone="secondary" fullWidth onPress={tellGate}>
          Tell the gate about a guest
        </Button>
      }
      onRefresh={() => {
        void slots.refetch();
        void guests.refetch();
      }}
      refreshing={slots.isRefetching || guests.isRefetching}
    >
      <Stack gap="sm">
        <Text variant="headline" accessibilityRole="header">
          Your slot
        </Text>
        {slotBody}
      </Stack>
      <Stack gap="sm">
        <Text variant="headline" accessibilityRole="header">
          Guests’ cars
        </Text>
        {guestBody}
      </Stack>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  icon: { borderRadius: radiusRoles.pill, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
