import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Banner,
  Button,
  Card,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  StatusChip,
  Text,
  useDesignSystem,
} from '@marzi/ui-native';

import { complaintTitle } from '../../src/components/complaints/ComplaintCard';
import { DetailRow } from '../../src/components/requests/DetailRow';
import { ProgressSteps } from '../../src/components/requests/ProgressSteps';
import { RatingSheet } from '../../src/components/requests/RatingSheet';
import { api } from '../../src/lib/api';
import {
  COMPLAINT_STEPS,
  complaintCategoryIcon,
  complaintStatus,
  complaintStepIndex,
  isComplaintResolved,
} from '../../src/utils/complaint';
import { lastUpdatedLabel } from '../../src/utils/last-updated';

type Complaint = {
  id: string;
  category?: string | null;
  title?: string | null;
  description?: string | null;
  status: string;
  createdAt: string;
  updatedAt?: string | null;
  isAnonymous?: boolean;
  photoUrl?: string | null;
  /** The society's note: why it was rejected, or what was done. */
  adminNote?: string | null;
  /** The assigned staff member's name (findOne flattens it). */
  assignedStaff?: string | null;
  /** Prisma Decimal — a string when set. */
  rating?: number | string | null;
};

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (!iso || isNaN(d.getTime())) return '—';
  return `${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, ${d.toLocaleTimeString(
    'en-IN',
    { hour: '2-digit', minute: '2-digit', hour12: true },
  )}`;
}

const back = () => (router.canGoBack() ? router.back() : router.replace('/complaints'));

/**
 * Complaints → a complaint's tracker: where it is (Raised → Being reviewed →
 * Resolved, the only states the backend has), what the society said, and,
 * once it is resolved, rating the resolution, once.
 */
export default function ComplaintDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const [rating, setRating] = useState(false);

  const query = useQuery<Complaint>({
    // ['complaint'] is what the complaint:updated socket event invalidates.
    queryKey: ['complaint', id],
    queryFn: () => api.get<Complaint>(`/complaints/${id}`),
    enabled: !!id,
  });

  const header = <ScreenHeader variant="compact" title="Your complaint" onBack={back} />;

  if (query.isPending) {
    return (
      <Screen header={header}>
        <Skeleton height={88} radius={radiusRoles.card} />
        <Skeleton height={200} radius={radiusRoles.card} />
      </Screen>
    );
  }
  const complaint = query.data;
  if (!complaint) {
    return (
      <Screen header={header}>
        <ErrorState onRetry={() => void query.refetch()} />
      </Screen>
    );
  }

  const status = complaintStatus(complaint.status);
  const lastUpdated = lastUpdatedLabel(complaint.createdAt, complaint.updatedAt);
  const resolved = isComplaintResolved(complaint.status);
  const rejected = String(complaint.status).toUpperCase() === 'REJECTED';
  const given = Math.round(Number(complaint.rating) || 0);

  const footer =
    resolved && !given ? (
      <Button size="lg" fullWidth icon="star-outline" onPress={() => setRating(true)}>
        Rate the resolution
      </Button>
    ) : undefined;

  return (
    <Screen
      header={header}
      footer={footer}
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      <SummaryCard complaint={complaint} />

      {rejected ? (
        <Banner
          tone="neutral"
          title="The society did not take this complaint up."
          body={complaint.adminNote ?? 'The society office can tell you more.'}
        />
      ) : (
        <Card>
          <Text variant="headline">Progress</Text>
          <ProgressSteps
            steps={COMPLAINT_STEPS}
            current={complaintStepIndex(complaint.status)}
            completed={resolved}
          />
        </Card>
      )}

      {!rejected && complaint.adminNote ? (
        <Banner
          tone={resolved ? 'success' : 'info'}
          title="From the society office"
          body={complaint.adminNote}
        />
      ) : null}

      {given ? <Banner tone="success" title={`You rated this ${given} out of 5.`} /> : null}

      <Card>
        <View style={styles.gap}>
          <Text variant="headline">Details</Text>
          <DetailRow label="Status" value={status.label} />
          <DetailRow label="Raised on" value={fmtDate(complaint.createdAt)} />
          {lastUpdated ? <DetailRow label="Last updated" value={lastUpdated} /> : null}
          <DetailRow label="About" value={complaintTitle(complaint)} />
          <DetailRow
            label="Looked after by"
            value={complaint.assignedStaff ?? 'The society office'}
          />
          <DetailRow label="Your name" value={complaint.isAnonymous ? 'Kept private' : 'Shown'} />
          {complaint.description ? (
            <>
              <Text variant="label" style={styles.topGap}>
                What you said
              </Text>
              <Text variant="body">{complaint.description}</Text>
            </>
          ) : null}
          {complaint.photoUrl && /^https?:\/\//.test(complaint.photoUrl) ? (
            <Image
              source={{ uri: complaint.photoUrl }}
              style={styles.photo}
              resizeMode="cover"
              accessibilityIgnoresInvertColors
              accessibilityLabel="The photo you sent"
            />
          ) : null}
        </View>
      </Card>

      <RatingSheet
        visible={rating}
        title="How was it resolved?"
        onClose={() => setRating(false)}
        send={({ rating: stars, comment }) =>
          api.post(`/complaints/${id}/rate`, {
            rating: stars,
            ...(comment ? { note: comment } : {}),
          })
        }
        onSent={() => {
          void qc.invalidateQueries({ queryKey: ['complaint', id] });
          void qc.invalidateQueries({ queryKey: ['my-complaints'] });
        }}
      />
    </Screen>
  );
}

function SummaryCard({ complaint }: { complaint: Complaint }) {
  const ds = useDesignSystem();
  const status = complaintStatus(complaint.status);
  return (
    <Card>
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: ds.colors['band-subtle'] }]}>
          <Ionicons
            name={complaintCategoryIcon(complaint.category)}
            size={24}
            color={ds.colors['primary-ink']}
          />
        </View>
        <View style={styles.flex1}>
          <Text variant="headline">{complaintTitle(complaint)}</Text>
          <Text variant="caption" tone="muted">
            {fmtDate(complaint.createdAt)}
          </Text>
        </View>
        <StatusChip tone={status.tone}>{status.label}</StatusChip>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  gap: { gap: 12 },
  topGap: { marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: {
    width: 48,
    height: 48,
    borderRadius: radiusRoles.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photo: { width: '100%', aspectRatio: 3 / 2, borderRadius: radiusRoles.card },
});
