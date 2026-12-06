import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Image, StyleSheet, View } from 'react-native';

import {
  Badge,
  Banner,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  Text,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { api } from '../../../src/lib/api';
import {
  arrivedLine,
  canDecideVisitor,
  decisionToast,
  deliveryPartnerLabel,
  visitorSettledMessage,
} from '../../../src/utils/visitor';

type Visitor = {
  id: string;
  name?: string;
  phone?: string;
  purpose?: string;
  photoUrl?: string;
  createdAt?: string;
  status?: string;
  approvalStatus?: string;
  type?: 'GUEST' | 'DELIVERY';
  deliveryPartner?: string | null;
};

type Decision = 'APPROVE' | 'REJECT' | 'LEAVE_AT_SECURITY';
type DecisionResult = { decision?: string; applied?: boolean };

const PHOTO = 160;

const back = () => (router.canGoBack() ? router.back() : router.replace('/visitors'));

/** Their photo, or their initial on the brand band when the gate took none. */
function Portrait({ visitor }: { visitor: Visitor }) {
  const ds = useDesignSystem();
  if (visitor.photoUrl) {
    return (
      <Image
        source={{ uri: visitor.photoUrl }}
        style={[styles.photo, { backgroundColor: ds.colors.band }]}
        accessibilityLabel={`Photo of ${visitor.name ?? 'the visitor'}, taken at the gate`}
      />
    );
  }
  return (
    <View
      style={[styles.photo, styles.initial, { backgroundColor: ds.colors.band }]}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Text variant="display" tone="primary">
        {(visitor.name?.trim() || '?').charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}

/**
 * Someone is at the gate and the guard is waiting for this household. Reached
 * from the arrival push or the Visitors tab. Each choice is offered only while
 * the request is open; the toast reports what actually happened, including
 * when another family member or the guard decided first.
 */
export default function VisitorReviewScreen() {
  const ds = useDesignSystem();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();

  const query = useQuery<Visitor>({
    queryKey: ['visitor', id],
    queryFn: () => api.get<Visitor>(`/visitors/${id}`),
    enabled: !!id,
  });

  const decide = useMutation<DecisionResult, Error, Decision>({
    mutationFn: (action) => api.post<DecisionResult>(`/visitors/${id}/decision`, { action }),
    onSuccess: (result) => {
      void qc.invalidateQueries({ queryKey: ['visitor', id] });
      void qc.invalidateQueries({ queryKey: ['my-visitors'] });
      toast.show(decisionToast(result ?? {}));
      back();
    },
    onError: (err) =>
      toast.show({
        tone: 'danger',
        message: err.message || 'Your answer did not reach the gate. Please try again.',
      }),
  });

  const header = <ScreenHeader variant="compact" title="Visitor at the gate" onBack={back} />;

  if (query.isPending) {
    return (
      <Screen header={header}>
        <View style={styles.center}>
          <Skeleton width={PHOTO} height={PHOTO} radius={PHOTO / 2} />
          <Skeleton width="60%" height={28} />
        </View>
      </Screen>
    );
  }
  if (query.isError && !query.data) {
    return (
      <Screen header={header}>
        <ErrorState onRetry={() => void query.refetch()} />
      </Screen>
    );
  }
  const visitor = query.data;
  if (!visitor) {
    return (
      <Screen header={header}>
        <EmptyState
          icon="person-outline"
          title="This request is no longer here"
          body="The gate may have settled it. Your visitors are on the Visitors tab."
          action={{ label: 'Go to Visitors', onPress: () => router.replace('/visitors') }}
        />
      </Screen>
    );
  }

  const open = canDecideVisitor(visitor);
  const settled = open ? null : visitorSettledMessage(visitor);
  const delivery = visitor.type === 'DELIVERY';
  const partner = delivery ? deliveryPartnerLabel(visitor.deliveryPartner) : undefined;
  const arrived = arrivedLine(visitor.createdAt);
  const name = visitor.name?.trim() || 'Visitor';
  const busy = (d: Decision) => decide.isPending && decide.variables === d;

  const footer = open ? (
    <View style={{ gap: ds.sizes.sectionGap }}>
      <Button
        size="lg"
        loading={busy('APPROVE')}
        disabled={decide.isPending}
        onPress={() => decide.mutate('APPROVE')}
        accessibilityLabel={`Let ${name} in`}
      >
        {delivery ? 'Let them in' : 'Approve entry'}
      </Button>
      {/* Only a delivery can be left at the desk; a guest has no such option. */}
      {delivery ? (
        <Button
          size="lg"
          tone="secondary"
          loading={busy('LEAVE_AT_SECURITY')}
          disabled={decide.isPending}
          onPress={() => decide.mutate('LEAVE_AT_SECURITY')}
        >
          Leave it at security
        </Button>
      ) : null}
      <Button
        size="lg"
        tone="destructive"
        loading={busy('REJECT')}
        disabled={decide.isPending}
        onPress={() => decide.mutate('REJECT')}
        accessibilityLabel={`Turn ${name} away`}
      >
        {delivery ? 'Turn away' : 'Deny entry'}
      </Button>
    </View>
  ) : undefined;

  return (
    <Screen
      header={header}
      footer={footer}
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      <Text variant="body" tone="muted">
        {open ? 'The guard is waiting for your answer.' : 'This request has already been answered.'}
      </Text>
      <Card padding="lg">
        <View style={[styles.center, { gap: ds.sizes.sectionGap }]}>
          <Portrait visitor={visitor} />
          {partner ? (
            // Badge hugs the start edge; this row centres it under the photo.
            <View style={styles.row}>
              <Badge tone="progress">{partner}</Badge>
            </View>
          ) : null}
          <Text variant="title1" style={styles.text}>
            {name}
          </Text>
          {visitor.purpose ? (
            <Text variant="body" tone="muted" style={styles.text}>
              {visitor.purpose}
            </Text>
          ) : null}
          {visitor.phone ? (
            <Text variant="body" tone="muted">
              {visitor.phone}
            </Text>
          ) : null}
          {arrived ? (
            <Text variant="caption" tone="muted" style={styles.text}>
              {arrived}
            </Text>
          ) : null}
        </View>
      </Card>
      {settled ? <Banner tone="neutral" title={settled.title} body={settled.body} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center' },
  row: { flexDirection: 'row', justifyContent: 'center' },
  photo: { width: PHOTO, height: PHOTO, borderRadius: PHOTO / 2 },
  initial: { alignItems: 'center', justifyContent: 'center' },
  text: { textAlign: 'center' },
});
