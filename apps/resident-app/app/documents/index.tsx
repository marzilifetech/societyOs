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
  StatusChip,
  Text,
  useDesignSystem,
} from '@marzi/ui-native';

import {
  REQUESTS_KEY,
  requestStatus,
  type DocumentRequest,
} from '../../src/components/documents/document';
import { api } from '../../src/lib/api';

const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
const ask = () => router.push('/documents/new');

/** Documents asked of the society office, and where each stands. */
export default function DocumentsScreen() {
  const ds = useDesignSystem();
  const query = useQuery({
    queryKey: REQUESTS_KEY,
    queryFn: () => api.get<DocumentRequest[]>('/document-requests/my'),
  });

  let body;
  if (query.isPending) {
    body = [1, 2].map((i) => <Skeleton key={i} height={88} radius={radiusRoles.card} />);
  } else if (query.isError && !query.data) {
    body = (
      <ErrorState
        body="Your document requests could not be loaded. Please try again."
        onRetry={() => void query.refetch()}
      />
    );
  } else if (query.data.length === 0) {
    body = (
      <EmptyState
        icon="document-text-outline"
        title="No document requests yet"
        body="Ask the society office for an NOC, a receipt or a certificate."
        action={{ label: 'Request a document', onPress: ask }}
      />
    );
  } else {
    const now = new Date();
    body = query.data.map((r) => {
      const status = requestStatus(r.status);
      const when = `Requested ${formatWhen(new Date(r.requestedAt), now)}`;
      return (
        <Card
          key={r.id}
          padding="lg"
          onPress={() => router.push(`/documents/${r.id}`)}
          accessibilityLabel={`${r.type}, ${status.label}, ${when}`}
        >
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
              <Ionicons
                name="document-text-outline"
                size={ds.sizes.iconMd}
                color={ds.colors['primary-ink']}
              />
            </View>
            <View style={styles.text}>
              <Text variant="bodyStrong">{r.type}</Text>
              <Text variant="caption" tone="muted">
                {when}
              </Text>
            </View>
            <StatusChip tone={status.tone}>{status.label}</StatusChip>
          </View>
        </Card>
      );
    });
  }

  return (
    <Screen
      header={
        <ScreenHeader
          variant="large"
          title="Documents"
          subtitle="Ask the society office for a certificate or a receipt."
          onBack={back}
        />
      }
      footer={
        query.data && query.data.length > 0 ? (
          <Button icon="add" fullWidth onPress={ask}>
            Request a document
          </Button>
        ) : undefined
      }
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  icon: { borderRadius: radiusRoles.pill, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
});
