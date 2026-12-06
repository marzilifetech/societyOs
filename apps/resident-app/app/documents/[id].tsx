import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { formatWhen } from '@marzi/ui-core';
import {
  Banner,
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
  useToast,
} from '@marzi/ui-native';

import { RatingHint, StarPicker } from '../../src/components/common/StarPicker';
import { Stars, ratingWords } from '../../src/components/common/Stars';
import {
  ratingOf,
  requestKey,
  REQUESTS_KEY,
  requestStatus,
  type DocumentRequest,
} from '../../src/components/documents/document';
import { api } from '../../src/lib/api';

const toList = () => router.replace('/documents');
const back = () => (router.canGoBack() ? router.back() : toList());
const isNotFound = (e: unknown) => (e as { status?: number } | null)?.status === 404;

/**
 * One document request: where it stands, the office's file to open, why it
 * was turned down, and a rating once it is done. The rating's comment box
 * is gone — the server never kept what was typed in it.
 */
export default function DocumentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const toast = useToast();
  const [stars, setStars] = useState(0);
  const [showErrors, setShowErrors] = useState(false);
  const [opening, setOpening] = useState(false);

  const query = useQuery({
    queryKey: requestKey(id),
    queryFn: () => api.get<DocumentRequest>(`/document-requests/${id}`),
    enabled: !!id,
    placeholderData: () =>
      qc.getQueryData<DocumentRequest[]>(REQUESTS_KEY)?.find((r) => r.id === id),
  });
  const req = query.data;

  const rate = useMutation<unknown, Error, number>({
    mutationFn: (rating) => api.post(`/document-requests/${id}/rating`, { rating }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: requestKey(id) });
      void qc.invalidateQueries({ queryKey: REQUESTS_KEY });
      toast.show({ tone: 'success', message: 'Thank you for rating it.' });
    },
    onError: (err) =>
      toast.show({ tone: 'danger', message: `Not sent. ${err.message || 'Please try again.'}` }),
  });

  const open = async () => {
    setOpening(true);
    try {
      // A short-lived link to the office's file.
      const r = await api.get<{ url: string }>(`/document-requests/${id}/download`);
      if (!r?.url) throw new Error('The file is not ready yet.');
      await Linking.openURL(r.url);
    } catch (e) {
      toast.show({
        tone: 'danger',
        message: `Could not open it. ${(e as Error).message || 'Please try again.'}`,
      });
    } finally {
      setOpening(false);
    }
  };

  const header = <ScreenHeader variant="large" title="Document request" onBack={back} />;

  if (!req) {
    let body;
    if (query.isPending) body = <Skeleton height={200} radius={radiusRoles.card} />;
    else if (isNotFound(query.error)) {
      body = (
        <EmptyState
          icon="document-text-outline"
          title="This request is no longer listed"
          action={{ label: 'See your requests', onPress: toList }}
        />
      );
    } else {
      body = (
        <ErrorState
          body="This request could not be loaded. Please try again."
          onRetry={() => void query.refetch()}
        />
      );
    }
    return <Screen header={header}>{body}</Screen>;
  }

  const status = requestStatus(req.status);
  const done = req.status === 'DELIVERED';
  const rated = ratingOf(req);

  return (
    <Screen
      header={header}
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching && !query.isPlaceholderData}
    >
      <Card padding="lg">
        <Stack gap="sm">
          <View style={styles.head}>
            <Text variant="headline" style={styles.flex1}>
              {req.type}
            </Text>
            <StatusChip tone={status.tone}>{status.label}</StatusChip>
          </View>
          <Text variant="caption" tone="muted">
            {`Requested ${formatWhen(new Date(req.requestedAt))}`}
          </Text>
          {req.notes ? <Text variant="body">{req.notes}</Text> : null}
        </Stack>
      </Card>

      {req.status === 'REJECTED' ? (
        <Banner
          tone="danger"
          title="The office turned this down"
          body={req.adminNotes || 'Ask the society office why.'}
        />
      ) : null}

      {req.url ? (
        <Button
          icon="document-attach-outline"
          fullWidth
          loading={opening}
          disabled={opening}
          onPress={() => void open()}
        >
          Open the document
        </Button>
      ) : null}
      {done && !req.url ? (
        <Banner
          tone="success"
          title="Ready at the office"
          body="Collect it from the society office."
        />
      ) : null}

      {done && rated > 0 ? (
        <Card padding="lg">
          <View
            style={styles.rated}
            accessible
            accessibilityLabel={`You rated it ${ratingWords(rated)}`}
          >
            <Text variant="bodyStrong">You rated it</Text>
            <Stars rating={rated} />
          </View>
        </Card>
      ) : null}
      {done && rated === 0 ? (
        <Card padding="lg">
          <Stack gap="sm" align="center">
            <Text variant="headline" accessibilityRole="header">
              How did the office do?
            </Text>
            <StarPicker
              value={stars}
              onChange={(n) => {
                setStars(n);
                setShowErrors(false);
              }}
            />
            <RatingHint rating={stars} showErrors={showErrors} />
            <Button
              tone="secondary"
              fullWidth
              loading={rate.isPending}
              disabled={rate.isPending}
              onPress={() => {
                if (stars === 0) {
                  setShowErrors(true);
                  return;
                }
                rate.mutate(stars);
              }}
            >
              Send rating
            </Button>
          </Stack>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex1: { flex: 1 },
  rated: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
