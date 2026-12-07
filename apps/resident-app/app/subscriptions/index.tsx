import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Button,
  Card,
  ChipGroup,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  IconButton,
  Screen,
  ScreenHeader,
  Skeleton,
  StatusChip,
  Text,
  TextField,
  useToast,
} from '@marzi/ui-native';

import { api } from '../../src/lib/api';
import {
  SUBSCRIPTION_FREQUENCIES,
  SUBSCRIPTION_TYPES,
  splitSubscriptions,
  subscriptionActions,
  subscriptionLine,
  subscriptionRequest,
  subscriptionStatus,
  type SubscriptionType,
} from '../../src/utils/subscription';

type Subscription = {
  id: string;
  type: string;
  provider: string;
  quantity: number;
  frequency: string;
  status: string;
  startDate: string;
};

type Action = 'pause' | 'resume' | 'cancel';

const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

const TYPE_OPTIONS = SUBSCRIPTION_TYPES.map(({ value, label }) => ({ value, label }));
const FREQUENCY_OPTIONS = SUBSCRIPTION_FREQUENCIES.map(({ value, label }) => ({ value, label }));

/**
 * Subscriptions: newspaper and milk deliveries — add one, pause or resume
 * it, or stop it (after asking).
 */
export default function SubscriptionsScreen() {
  const qc = useQueryClient();
  const toast = useToast();
  const [showForm, setShowForm] = useState(false);
  const [type, setType] = useState<SubscriptionType>('NEWSPAPER');
  const [provider, setProvider] = useState('');
  const [providerError, setProviderError] = useState<string | undefined>();
  const [quantity, setQuantity] = useState('1');
  const [frequency, setFrequency] = useState<string>('DAILY');
  const [stopping, setStopping] = useState<Subscription | null>(null);

  const query = useQuery<Subscription[]>({
    queryKey: ['subscriptions'],
    queryFn: () => api.get<Subscription[]>('/subscriptions'),
  });

  const addMutation = useMutation({
    mutationFn: (body: object) => api.post('/subscriptions', body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['subscriptions'] });
      setShowForm(false);
      setProvider('');
      setQuantity('1');
      toast.show({ tone: 'success', message: 'Delivery added.' });
    },
    onError: () =>
      toast.show({ tone: 'danger', message: 'Could not add the delivery. Please try again.' }),
  });

  const actionMutation = useMutation({
    // The API takes PATCH for pause/cancel but POST for resume.
    mutationFn: ({ id, action }: { id: string; action: Action }) =>
      action === 'resume'
        ? api.post(`/subscriptions/${id}/resume`, {})
        : api.patch(`/subscriptions/${id}/${action}`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['subscriptions'] }),
    onError: () =>
      toast.show({ tone: 'danger', message: 'That did not go through. Please try again.' }),
  });

  const handleAdd = () => {
    if (!provider.trim()) {
      setProviderError('Enter who delivers it.');
      return;
    }
    addMutation.mutate(subscriptionRequest({ type, provider, quantity, frequency }));
  };

  const { current, cancelled } = splitSubscriptions(query.data);

  const header = (
    <ScreenHeader
      variant="large"
      title="Subscriptions"
      subtitle="Newspaper and milk deliveries"
      onBack={back}
      actions={
        <IconButton
          icon={showForm ? 'close' : 'add'}
          accessibilityLabel={showForm ? 'Close the form' : 'Add a delivery'}
          onPress={() => setShowForm((v) => !v)}
        />
      }
    />
  );

  let list;
  if (query.isPending) {
    list = [1, 2].map((i) => <Skeleton key={i} height={120} radius={radiusRoles.card} />);
  } else if (query.isError && !query.data) {
    list = <ErrorState onRetry={() => void query.refetch()} />;
  } else if (!query.data?.length) {
    list = showForm ? null : (
      <Card padding="none">
        <EmptyState
          icon="repeat-outline"
          title="No deliveries yet"
          body="Set up a daily or weekly newspaper or milk delivery."
          action={{ label: 'Set one up', onPress: () => setShowForm(true) }}
        />
      </Card>
    );
  } else {
    list = (
      <>
        {current.length > 0 ? <Text variant="title3">Your deliveries</Text> : null}
        {current.map((s) => (
          <SubscriptionCard
            key={s.id}
            sub={s}
            busy={actionMutation.isPending}
            onAction={(action) =>
              action === 'cancel' ? setStopping(s) : actionMutation.mutate({ id: s.id, action })
            }
          />
        ))}
        {cancelled.length > 0 ? <Text variant="title3">Stopped deliveries</Text> : null}
        {cancelled.map((s) => (
          <SubscriptionCard key={s.id} sub={s} />
        ))}
      </>
    );
  }

  return (
    <Screen header={header} onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      {showForm ? (
        <Card>
          <View style={styles.form}>
            <Text variant="headline">Add a delivery</Text>
            <ChipGroup
              accessibilityLabel="What is delivered"
              options={TYPE_OPTIONS}
              value={[type]}
              onChange={(v) => setType(v[0] ?? type)}
            />
            <TextField
              label="Who delivers it"
              value={provider}
              onChangeText={(text) => {
                setProvider(text);
                setProviderError(undefined);
              }}
              placeholder="e.g. Times of India, Mother Dairy"
              error={providerError}
            />
            <TextField
              label="How many"
              value={quantity}
              onChangeText={setQuantity}
              keyboardType="number-pad"
            />
            <ChipGroup
              accessibilityLabel="How often"
              options={FREQUENCY_OPTIONS}
              value={[frequency]}
              onChange={(v) => setFrequency(v[0] ?? frequency)}
            />
            <Button size="lg" fullWidth loading={addMutation.isPending} onPress={handleAdd}>
              Add delivery
            </Button>
          </View>
        </Card>
      ) : null}

      {list}

      <ConfirmDialog
        visible={stopping !== null}
        title="Stop this delivery?"
        body={
          stopping
            ? `${stopping.provider} will stop delivering. You can set it up again later.`
            : undefined
        }
        confirmLabel="Stop delivery"
        cancelLabel="Keep it"
        destructive
        onConfirm={() => {
          if (stopping) actionMutation.mutate({ id: stopping.id, action: 'cancel' });
          setStopping(null);
        }}
        onCancel={() => setStopping(null)}
      />
    </Screen>
  );
}

function SubscriptionCard({
  sub,
  busy = false,
  onAction,
}: {
  sub: Subscription;
  busy?: boolean;
  onAction?: (action: Action) => void;
}) {
  const status = subscriptionStatus(sub.status);
  const can = subscriptionActions(sub.status);
  return (
    <Card>
      <View style={styles.card}>
        <View style={styles.between}>
          <Text variant="headline" style={styles.flex1}>
            {sub.provider}
          </Text>
          <StatusChip tone={status.tone}>{status.label}</StatusChip>
        </View>
        <Text variant="body" tone="muted">
          {subscriptionLine(sub)}
        </Text>
        {onAction && (can.pause || can.resume || can.cancel) ? (
          <View style={styles.actions}>
            {can.pause ? (
              <Button
                tone="outline"
                size="sm"
                icon="pause"
                disabled={busy}
                accessibilityLabel={`Pause ${sub.provider}`}
                onPress={() => onAction('pause')}
              >
                Pause
              </Button>
            ) : null}
            {can.resume ? (
              <Button
                tone="outline"
                size="sm"
                icon="play"
                disabled={busy}
                accessibilityLabel={`Resume ${sub.provider}`}
                onPress={() => onAction('resume')}
              >
                Resume
              </Button>
            ) : null}
            {can.cancel ? (
              <Button
                tone="ghost"
                size="sm"
                icon="close"
                disabled={busy}
                accessibilityLabel={`Stop ${sub.provider}`}
                onPress={() => onAction('cancel')}
              >
                Stop
              </Button>
            ) : null}
          </View>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  form: { gap: 16 },
  card: { gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex1: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
});
