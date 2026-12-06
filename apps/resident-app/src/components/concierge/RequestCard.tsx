import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Card, StatusChip, Text, useDesignSystem } from '@marzi/ui-native';

import { conciergeStatus, conciergeStatusTone, conciergeTypeLabel } from '../../utils/concierge';

export type ConciergeRequestSummary = {
  id: string;
  category?: string;
  type?: string;
  description: string;
  status: string;
  createdAt: string;
  staffName?: string;
};

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (!iso || isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * One help request in a list (the Concierge hub, Request history): a single
 * large target, announced in words ("Heavy Lifting, In Progress, with
 * Ramesh. Opens the tracker."), that opens the request's tracker.
 */
export function RequestCard({ request }: { request: ConciergeRequestSummary }) {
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
  gap: { gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex1: { flex: 1 },
});
