import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  Screen,
  ScreenHeader,
  Skeleton,
  StatusChip,
  Text,
  useDesignSystem,
} from '@marzi/ui-native';

import { api } from '../../src/lib/api';
import {
  conciergeStatus,
  conciergeStatusTone,
  conciergeTypeLabel,
  isConciergeActive,
} from '../../src/utils/concierge';

type HelpRequest = {
  id: string;
  category?: string;
  type?: string;
  description: string;
  urgency?: string;
  status: string;
  createdAt: string;
  preferredTime?: string;
  staffName?: string;
};

type IconName = ComponentProps<typeof Ionicons>['name'];

/** `value` is what the form sends as the request's category. */
const CATEGORIES: { value: string; icon: IconName; subtitle: string }[] = [
  { value: 'Package Pickup', icon: 'cube-outline', subtitle: 'Collect a parcel or package' },
  { value: 'Heavy Lifting', icon: 'barbell-outline', subtitle: 'Move furniture or appliances' },
  {
    value: 'Document Collect',
    icon: 'document-text-outline',
    subtitle: 'Pick up letters or documents',
  },
  { value: 'Elderly Assist', icon: 'accessibility-outline', subtitle: 'Help getting around' },
  { value: 'Minor Fix', icon: 'construct-outline', subtitle: 'Small repairs in the flat' },
  { value: 'Other Help', icon: 'help-circle-outline', subtitle: 'Any other help needed' },
];

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (!iso || isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

/**
 * Concierge (Home → Concierge): choose what you need help with, and follow
 * the requests still open. Finished ones are in the history.
 */
export default function HelpRequestsScreen() {
  const query = useQuery<HelpRequest[]>({
    queryKey: ['concierge-requests'],
    queryFn: () => api.get<HelpRequest[]>('/concierge/my'),
  });
  const active = (query.data ?? []).filter((r) => isConciergeActive(r.status));

  let requests;
  if (query.isPending) {
    requests = (
      <>
        <Skeleton height={112} radius={radiusRoles.card} />
        <Skeleton height={112} radius={radiusRoles.card} />
      </>
    );
  } else if (query.isError && !query.data) {
    // A failed load must never read as "no requests".
    requests = <ErrorState onRetry={() => void query.refetch()} />;
  } else if (active.length === 0) {
    requests = (
      <Card padding="none">
        <EmptyState
          icon="help-buoy-outline"
          title="No active requests"
          body="Choose what you need above, and a staff member will come to help."
        />
      </Card>
    );
  } else {
    requests = active.map((r) => <ActiveRequest key={r.id} request={r} />);
  }

  return (
    <Screen
      header={
        <ScreenHeader
          variant="large"
          title="Concierge"
          subtitle="Staff help with errands and small jobs around your flat."
          onBack={back}
          actions={
            <IconButton
              icon="time-outline"
              accessibilityLabel="Request history"
              onPress={() => router.push('/help-requests/history')}
            />
          }
        />
      }
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      <Text variant="title3">What do you need help with?</Text>
      <View style={styles.grid}>
        {CATEGORIES.map((c) => (
          <CategoryTile key={c.value} category={c} />
        ))}
      </View>
      <Text variant="title3">Active requests</Text>
      {requests}
    </Screen>
  );
}

function CategoryTile({ category }: { category: (typeof CATEGORIES)[number] }) {
  const ds = useDesignSystem();
  return (
    <View style={styles.tile}>
      <Card
        accessibilityLabel={`${category.value}. ${category.subtitle}.`}
        onPress={() =>
          router.push({ pathname: '/help-requests/new', params: { category: category.value } })
        }
      >
        <View style={styles.tileBody}>
          <View style={[styles.icon, { backgroundColor: ds.colors['band-subtle'] }]}>
            <Ionicons name={category.icon} size={28} color={ds.colors['primary-ink']} />
          </View>
          <Text variant="bodyStrong" style={styles.centerText}>
            {category.value}
          </Text>
          <Text variant="caption" tone="muted" style={styles.centerText}>
            {category.subtitle}
          </Text>
        </View>
      </Card>
    </View>
  );
}

function ActiveRequest({ request }: { request: HelpRequest }) {
  const ds = useDesignSystem();
  const status = conciergeStatus(request.status);
  const label = request.category ?? conciergeTypeLabel(request.type);
  const meta = [fmtDate(request.createdAt), request.staffName].filter(Boolean).join(' · ');
  return (
    <Card
      accessibilityLabel={`${label}, ${status.label}${
        request.staffName ? `, with ${request.staffName}` : ''
      }. Opens the tracker.`}
      onPress={() => router.push(`/help-requests/${request.id}`)}
    >
      <View style={styles.gap}>
        <View style={styles.between}>
          <Text variant="headline" style={styles.flex1}>
            {label}
          </Text>
          <StatusChip tone={conciergeStatusTone(request.status)}>{status.label}</StatusChip>
        </View>
        {request.description ? (
          <Text variant="body" tone="muted" numberOfLines={2}>
            {request.description}
          </Text>
        ) : null}
        <View style={styles.between}>
          <Text variant="caption" tone="muted" style={styles.flex1}>
            {meta}
          </Text>
          <Ionicons name="chevron-forward" size={20} color={ds.colors['muted-foreground']} />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  tile: { width: '48%' },
  tileBody: { alignItems: 'center', gap: 6 },
  icon: {
    width: 56,
    height: 56,
    borderRadius: radiusRoles.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerText: { textAlign: 'center' },
  gap: { gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex1: { flex: 1 },
});
