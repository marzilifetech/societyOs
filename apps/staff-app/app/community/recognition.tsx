import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Badge,
  Banner,
  BottomSheet,
  Button,
  Card,
  ChipGroup,
  EmptyState,
  SegmentedControl,
  Skeleton,
  Text,
  TextField,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { ErrorCard } from '../../src/components/ErrorCard';
import { AppHeader } from '../../src/components/ui/AppHeader';
import { api } from '../../src/lib/api';
import { errorText } from '../../src/lib/doctor';
import { istDayLabel } from '../../src/lib/ist-time';
import { unwrapList } from '../../src/lib/unwrapped-get';

/** A row of GET /staff/community/recognition. */
type Kudos = {
  id: string;
  staffId: string;
  staffName?: string | null;
  awardedByName?: string | null;
  message: string;
  createdAt: string;
};

type Colleague = { id: string; name: string };
type Tab = 'everyone' | 'mine';

const BOARD = '/staff/community/recognition';
const MIN_MESSAGE = 5;
const MAX_MESSAGE = 500;

/**
 * Staff → Recognition (BRD 4.6): kudos from the office and from colleagues.
 * "For you" is filtered by the server with the reader's own staff id. Kudos
 * go straight onto the board; the old pop-up promised an admin review that
 * never existed.
 */
export default function RecognitionScreen() {
  const ds = useDesignSystem();
  const [tab, setTab] = useState<Tab>('everyone');
  const [sending, setSending] = useState(false);

  const { data: me } = useQuery({
    queryKey: ['staff-profile'],
    queryFn: () => api.get<{ id: string }>('/staff/profile'),
  });
  const myId = me?.id;

  const {
    data: board = [],
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['recognition', tab, myId ?? null],
    queryFn: () =>
      unwrapList<Kudos>(
        tab === 'mine' ? `${BOARD}?staffId=${encodeURIComponent(myId ?? '')}` : BOARD,
      ),
    enabled: tab === 'everyone' || !!myId,
  });

  let body;
  if (isLoading) {
    body = (
      <View testID="recognition-loading" style={styles.gap}>
        <Skeleton height={112} radius={radiusRoles.card} />
        <Skeleton height={112} radius={radiusRoles.card} />
      </View>
    );
  } else if (isError) {
    body = <ErrorCard message="Could not load recognition." onRetry={() => void refetch()} />;
  } else if (board.length === 0) {
    body = (
      <Card padding="none">
        <EmptyState
          icon="ribbon-outline"
          title={tab === 'mine' ? 'No kudos for you yet' : 'No kudos yet'}
          body="When the office or a colleague thanks someone, it shows here."
        />
      </Card>
    );
  } else {
    body = board.map((k) => {
      const from = k.awardedByName ? `From ${k.awardedByName}` : 'From the office';
      const day = istDayLabel(k.createdAt);
      return (
        <Card key={k.id} testID={`kudos-${k.id}`}>
          <View style={styles.gapTight}>
            <View style={styles.row}>
              <Text variant="title3" style={styles.fill}>
                {k.staffName ?? 'A colleague'}
              </Text>
              {myId && k.staffId === myId ? <Badge tone="success">For you</Badge> : null}
            </View>
            <Text variant="caption" tone="muted">
              {day ? `${from} · ${day}` : from}
            </Text>
            <Text variant="body">{`“${k.message}”`}</Text>
          </View>
        </Card>
      );
    });
  }

  return (
    <SafeAreaView
      testID="staff-recognition"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title="Recognition" subtitle="Kudos from the office and colleagues" />
      <ScrollView
        style={styles.fill}
        contentContainerStyle={{ padding: ds.sizes.screenPadding, gap: ds.sizes.sectionGap }}
        refreshControl={
          <RefreshControl refreshing={isFetching && !isLoading} onRefresh={() => void refetch()} />
        }
      >
        <Button icon="heart-outline" fullWidth onPress={() => setSending(true)}>
          Send kudos
        </Button>
        <SegmentedControl
          accessibilityLabel="Whose kudos"
          options={[
            { value: 'everyone', label: 'Everyone' },
            { value: 'mine', label: 'For you' },
          ]}
          value={tab}
          onChange={setTab}
        />
        {body}
      </ScrollView>
      <KudosSheet visible={sending} myId={myId} onClose={() => setSending(false)} />
    </SafeAreaView>
  );
}

function KudosSheet({
  visible,
  myId,
  onClose,
}: {
  visible: boolean;
  myId?: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [staffId, setStaffId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState<string | null>(null);

  const colleagues = useQuery({
    queryKey: ['staff-colleagues'],
    queryFn: () => unwrapList<Colleague>('/staff/community/staff-list'),
    enabled: visible,
  });

  const others = (colleagues.data ?? []).filter((c) => c.id !== myId);
  const needle = search.trim().toLowerCase();
  const shown = needle ? others.filter((c) => c.name.toLowerCase().includes(needle)) : others;
  const chosen = others.find((c) => c.id === staffId);
  const words = message.trim();

  const reset = () => {
    setSearch('');
    setStaffId(null);
    setMessage('');
    setFailure(null);
  };

  const send = useMutation({
    mutationFn: () => api.post(BOARD, { staffId, message: words }),
    onSuccess: () => {
      toast.show({
        message: `Kudos posted for ${chosen?.name ?? 'your colleague'}`,
        tone: 'success',
      });
      void qc.invalidateQueries({ queryKey: ['recognition'] });
      reset();
      onClose();
    },
    onError: (err: unknown) => setFailure(errorText(err)),
  });

  const ready = !!chosen && words.length >= MIN_MESSAGE && words.length <= MAX_MESSAGE;

  let picker;
  if (colleagues.isLoading) {
    picker = <Skeleton height={48} radius={radiusRoles.card} />;
  } else if (colleagues.isError) {
    picker = (
      <ErrorCard
        message="Could not load your colleagues."
        onRetry={() => void colleagues.refetch()}
      />
    );
  } else if (shown.length === 0) {
    picker = (
      <Text variant="body" tone="muted">
        {needle ? `Nobody called “${search.trim()}”` : 'No colleagues to thank yet.'}
      </Text>
    );
  } else {
    picker = (
      <ChipGroup
        accessibilityLabel="Colleague"
        options={shown.map((c) => ({ value: c.id, label: c.name }))}
        value={staffId ? [staffId] : []}
        onChange={(v) => setStaffId(v[0] ?? null)}
      />
    );
  }

  return (
    <BottomSheet
      visible={visible}
      title="Send kudos"
      onClose={() => {
        reset();
        onClose();
      }}
      testID="kudos-sheet"
    >
      <ScrollView contentContainerStyle={styles.sheet} keyboardShouldPersistTaps="handled">
        <Text variant="body" tone="muted">
          It goes on this board, for every colleague to see.
        </Text>
        <TextField label="Find a colleague" value={search} onChangeText={setSearch} />
        {picker}
        <TextField
          label="What did they do well?"
          value={message}
          onChangeText={(v) => {
            setMessage(v);
            setFailure(null);
          }}
          multiline
          lines={3}
          maxLength={MAX_MESSAGE}
          hint={`At least ${MIN_MESSAGE} characters`}
        />
        {failure ? <Banner tone="danger" title="Kudos not posted" body={failure} /> : null}
        <Button
          fullWidth
          icon="send-outline"
          disabled={!ready}
          loading={send.isPending}
          onPress={() => send.mutate()}
        >
          Post kudos
        </Button>
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  gap: { gap: 12 },
  gapTight: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sheet: { gap: 16 },
});
