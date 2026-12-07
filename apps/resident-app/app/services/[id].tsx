import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Banner,
  BottomSheet,
  Button,
  Card,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  StatusChip,
  Text,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { DetailRow } from '../../src/components/requests/DetailRow';
import { ProgressSteps } from '../../src/components/requests/ProgressSteps';
import { RatingSheet } from '../../src/components/requests/RatingSheet';
import type { ServiceRequestSummary } from '../../src/components/services/ServiceCard';
import { useRefreshOnFocus } from '../../src/hooks/useRefreshOnFocus';
import { api } from '../../src/lib/api';
import { lastUpdatedLabel } from '../../src/utils/last-updated';
import {
  SERVICE_STEPS,
  findServiceCategory,
  isServiceActive,
  serviceProviderName,
  serviceStatus,
  serviceStepIndex,
} from '../../src/utils/service-request';

type ServiceRequest = ServiceRequestSummary & {
  updatedAt?: string | null;
  adminNote?: string | null;
  rejectedReason?: string | null;
  /** Prisma Decimal — a string when set. */
  rating?: number | string | null;
};

function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return `${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, ${d.toLocaleTimeString(
    'en-IN',
    { hour: '2-digit', minute: '2-digit', hour12: true },
  )}`;
}

const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/services'));

function useRefreshRequest(id: string) {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ['my-service-requests'] });
    void qc.invalidateQueries({ queryKey: ['service-request', id] });
  };
}

/**
 * Services → a request's tracker: where it is, who is coming and when, and
 * the two things a resident can do with it. Cancel is offered while it is
 * open; rating once it is completed (the backend refuses any other state),
 * and only once.
 */
export default function ServiceDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [sheet, setSheet] = useState<'cancel' | 'rate' | null>(null);
  const refresh = useRefreshRequest(id);

  const query = useQuery<ServiceRequest>({
    // ['service-request'] is what the service-request:updated socket event
    // invalidates.
    queryKey: ['service-request', id],
    queryFn: () => api.get<ServiceRequest>(`/service-requests/${id}`),
    enabled: !!id,
  });
  // Staff move jobs on while the resident is elsewhere; show it on return.
  useRefreshOnFocus(query.refetch);

  const header = <ScreenHeader variant="compact" title="Your request" onBack={back} />;

  if (query.isPending) {
    return (
      <Screen header={header}>
        <Skeleton height={88} radius={radiusRoles.card} />
        <Skeleton height={240} radius={radiusRoles.card} />
      </Screen>
    );
  }
  const request = query.data;
  if (!request) {
    return (
      <Screen header={header}>
        <ErrorState onRetry={() => void query.refetch()} />
      </Screen>
    );
  }

  const key = String(request.status ?? '').toUpperCase();
  const status = serviceStatus(key);
  const lastUpdated = lastUpdatedLabel(request.createdAt, request.updatedAt);
  const active = isServiceActive(key);
  const cancelled = key === 'CANCELLED';
  const rejected = key === 'REJECTED';
  const completed = key === 'COMPLETED' || key === 'CLOSED';
  const given = Math.round(Number(request.rating) || 0);
  const provider = serviceProviderName(request);

  let footer;
  if (key === 'COMPLETED' && !given) {
    footer = (
      <Button size="lg" fullWidth icon="star-outline" onPress={() => setSheet('rate')}>
        Rate the service
      </Button>
    );
  } else if (active) {
    footer = (
      <Button size="lg" tone="outline" fullWidth onPress={() => setSheet('cancel')}>
        Cancel request
      </Button>
    );
  }

  let progress;
  if (cancelled) {
    progress = <Banner tone="neutral" title="This request was cancelled." />;
  } else if (rejected) {
    progress = (
      <Banner
        tone="neutral"
        title="The society could not take this request up."
        body={
          request.rejectedReason ?? request.adminNote ?? 'The society office can tell you more.'
        }
      />
    );
  } else {
    progress = (
      <Card>
        <Text variant="headline">Progress</Text>
        <ProgressSteps
          steps={SERVICE_STEPS}
          current={serviceStepIndex(key)}
          completed={completed}
        />
      </Card>
    );
  }

  return (
    <Screen
      header={header}
      footer={footer}
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      <SummaryCard request={request} />
      {progress}
      {!rejected && request.adminNote ? (
        <Banner tone="info" title="From the society office" body={request.adminNote} />
      ) : null}
      {given ? <Banner tone="success" title={`You rated this ${given} out of 5.`} /> : null}

      <Card>
        <View style={styles.gap}>
          <Text variant="headline">Details</Text>
          <DetailRow label="Status" value={status.label} />
          <DetailRow
            label="When"
            value={
              request.scheduledTime
                ? fmtDateTime(request.scheduledTime)
                : (request.preferredTime ?? 'Any time')
            }
          />
          <DetailRow label="Service" value={request.category} />
          <DetailRow label="Who is coming" value={provider ?? 'Not assigned yet'} />
          <DetailRow label="Requested on" value={fmtDateTime(request.createdAt)} />
          {lastUpdated ? <DetailRow label="Last updated" value={lastUpdated} /> : null}
          {request.description ? (
            <>
              <Text variant="label" style={styles.topGap}>
                What needs doing
              </Text>
              <Text variant="body">{request.description}</Text>
            </>
          ) : null}
        </View>
      </Card>

      <CancelSheet
        id={id}
        visible={sheet === 'cancel'}
        onClose={() => setSheet(null)}
        onCancelled={refresh}
      />
      <RatingSheet
        visible={sheet === 'rate'}
        title="How was the service?"
        onClose={() => setSheet(null)}
        send={({ rating: stars, comment }) =>
          api.post(`/service-requests/${id}/rate`, {
            rating: stars,
            ...(comment ? { note: comment } : {}),
          })
        }
        onSent={refresh}
      />
    </Screen>
  );
}

function SummaryCard({ request }: { request: ServiceRequest }) {
  const ds = useDesignSystem();
  const status = serviceStatus(request.status);
  const icon = findServiceCategory(request.category)?.icon ?? 'construct-outline';
  return (
    <Card>
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: ds.colors['band-subtle'] }]}>
          <Ionicons name={icon} size={24} color={ds.colors['primary-ink']} />
        </View>
        <View style={styles.flex1}>
          <Text variant="headline">{request.category}</Text>
          <Text variant="caption" tone="muted">
            {fmtDateTime(request.createdAt)}
          </Text>
        </View>
        <StatusChip tone={status.tone}>{status.label}</StatusChip>
      </View>
    </Card>
  );
}

/**
 * One plain question. PATCH /cancel takes no body, so there is no reason to
 * ask for: the old sheet's reason chips were thrown away by the backend.
 */
function CancelSheet({
  id,
  visible,
  onClose,
  onCancelled,
}: {
  id: string;
  visible: boolean;
  onClose: () => void;
  onCancelled: () => void;
}) {
  const toast = useToast();
  const cancel = useMutation<unknown, Error>({
    mutationFn: () => api.patch(`/service-requests/${id}/cancel`, {}),
    onSuccess: () => {
      onCancelled();
      onClose();
      toast.show({ tone: 'success', message: 'Request cancelled. The society has been told.' });
    },
  });

  return (
    <BottomSheet
      testID="cancel-sheet"
      visible={visible}
      title="Cancel this request?"
      onClose={onClose}
      closeLabel="Keep request"
    >
      <View style={styles.sheet}>
        <Text variant="body">If someone was assigned, they will not come.</Text>
        {cancel.isError ? (
          <Banner tone="danger" title="Not cancelled" body={cancel.error.message} />
        ) : null}
        <Button
          tone="destructive"
          fullWidth
          loading={cancel.isPending}
          disabled={cancel.isPending}
          onPress={() => cancel.mutate()}
        >
          Cancel this request
        </Button>
      </View>
    </BottomSheet>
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
  sheet: { gap: 16 },
});
