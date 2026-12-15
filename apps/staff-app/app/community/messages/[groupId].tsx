import {
  type InfiniteData,
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Banner,
  Button,
  Card,
  EmptyState,
  IconButton,
  Skeleton,
  Text,
  TextField,
  useDesignSystem,
} from '@marzi/ui-native';

import { ErrorCard } from '../../../src/components/ErrorCard';
import { AppHeader } from '../../../src/components/ui/AppHeader';
import { api } from '../../../src/lib/api';
import { errorText } from '../../../src/lib/doctor';
import { istDateTimeLabel } from '../../../src/lib/ist-time';
import { subscribe } from '../../../src/lib/socket';
import { unwrapList } from '../../../src/lib/unwrapped-get';

/** A message of GET/POST /staff/community/messages/:groupId and the `staff:msg` event. */
type Message = {
  id: string;
  groupId: string;
  senderId: string;
  senderName?: string | null;
  body: string;
  createdAt: string;
};

type Pages = InfiniteData<Message[], string | null>;

/** The server's page size: a full page means there may be older messages. */
const PAGE = 50;
const MAX_BODY = 2000;

/** Put a message at the newest end, once, whatever page it would fall on. */
function addMessage(qc: QueryClient, groupId: string, m: Message) {
  qc.setQueryData<Pages>(['msgs', groupId], (old) => {
    if (!old) return old;
    if (old.pages.some((p) => p.some((x) => x.id === m.id))) return old;
    const [first = [], ...rest] = old.pages;
    return { ...old, pages: [[m, ...first], ...rest] };
  });
}

/**
 * Staff → a group's chat (BRD 4.6). Messages name their sender and time in
 * India time. A message that fails to send keeps its words in the box and
 * says why; the old screen dropped them. Older messages come 50 at a time.
 */
export default function GroupChatScreen() {
  const ds = useDesignSystem();
  const qc = useQueryClient();
  const { groupId = '', name } = useLocalSearchParams<{ groupId: string; name?: string }>();
  const path = `/staff/community/messages/${encodeURIComponent(groupId)}`;
  const [text, setText] = useState('');
  const [failure, setFailure] = useState<string | null>(null);

  const { data: me } = useQuery({
    queryKey: ['staff-profile'],
    queryFn: () => api.get<{ id: string }>('/staff/profile'),
  });

  const chat = useInfiniteQuery({
    queryKey: ['msgs', groupId],
    queryFn: ({ pageParam }) =>
      unwrapList<Message>(pageParam ? `${path}?cursor=${encodeURIComponent(pageParam)}` : path),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.length >= PAGE ? last[last.length - 1]?.id : undefined),
    enabled: !!groupId,
  });
  const messages = chat.data?.pages.flat() ?? [];

  // The socket is in every group this person belongs to: keep only this one's.
  useEffect(() => {
    if (!groupId) return undefined;
    return subscribe('staff:msg', (data) => {
      const m = data as Message;
      if (m?.groupId === groupId && m.id) addMessage(qc, groupId, m);
    });
  }, [groupId, qc]);

  const words = text.trim();
  const send = useMutation({
    mutationFn: (body: string) => api.post<Message>(path, { body }),
    onSuccess: (saved, body) => {
      addMessage(qc, groupId, saved);
      // Clear only what was sent: words typed while it was sending stay.
      setText((current) => (current.trim() === body ? '' : current));
      setFailure(null);
      void qc.invalidateQueries({ queryKey: ['msg-groups'] });
    },
    onError: (err) => setFailure(errorText(err)),
  });
  const ready = !!words && !send.isPending;

  let body;
  if (chat.isLoading) {
    body = (
      <View testID="chat-loading" style={[styles.fill, { padding: ds.sizes.screenPadding }]}>
        <View style={styles.gap}>
          <Skeleton height={64} radius={radiusRoles.card} />
          <Skeleton height={64} radius={radiusRoles.card} />
          <Skeleton height={64} radius={radiusRoles.card} />
        </View>
      </View>
    );
  } else if (chat.isError) {
    body = (
      <View style={[styles.fill, { padding: ds.sizes.screenPadding }]}>
        <ErrorCard message="Could not load messages." onRetry={() => void chat.refetch()} />
      </View>
    );
  } else if (messages.length === 0) {
    body = (
      <View style={[styles.fill, { padding: ds.sizes.screenPadding }]}>
        <Card padding="none">
          <EmptyState
            icon="chatbubbles-outline"
            title="No messages yet"
            body="Say hello to your team."
          />
        </Card>
      </View>
    );
  } else {
    body = (
      <FlatList
        data={messages}
        keyExtractor={(m) => m.id}
        inverted
        style={styles.fill}
        contentContainerStyle={[styles.gap, { padding: ds.sizes.screenPadding }]}
        initialNumToRender={15}
        windowSize={7}
        renderItem={({ item }) => <Bubble m={item} mine={!!me?.id && item.senderId === me.id} />}
        // Inverted: the footer sits above the oldest message.
        ListFooterComponent={
          chat.hasNextPage ? (
            <Button
              tone="outline"
              icon="time-outline"
              loading={chat.isFetchingNextPage}
              onPress={() => void chat.fetchNextPage()}
            >
              Show earlier messages
            </Button>
          ) : null
        }
      />
    );
  }

  return (
    <SafeAreaView
      testID="staff-chat"
      edges={['top', 'bottom']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title={name || 'Group chat'} />
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {body}
        <View
          style={[
            styles.composer,
            {
              padding: ds.sizes.screenPadding,
              borderTopColor: ds.colors.border,
              backgroundColor: ds.colors.card,
            },
          ]}
        >
          {failure ? <Banner tone="danger" title="Message not sent" body={failure} /> : null}
          <View style={styles.composerRow}>
            <View style={styles.fill}>
              <TextField
                label="Message"
                value={text}
                onChangeText={setText}
                multiline
                lines={2}
                maxLength={MAX_BODY}
              />
            </View>
            <IconButton
              icon="send"
              tone="primary"
              size="lg"
              accessibilityLabel="Send message"
              disabled={!ready}
              onPress={() => send.mutate(words)}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** One message: theirs on the left with their name, mine on the right. */
function Bubble({ m, mine }: { m: Message; mine: boolean }) {
  const ds = useDesignSystem();
  const who = mine ? 'You' : m.senderName?.trim() || 'A colleague';
  const when = istDateTimeLabel(m.createdAt);
  const ink = mine ? { color: ds.colors['primary-foreground'] } : undefined;
  return (
    <View
      accessible
      accessibilityLabel={`${who}, ${when}: ${m.body}`}
      style={[
        styles.bubble,
        { borderRadius: radiusRoles.card },
        mine ? styles.mine : styles.theirs,
        mine
          ? { backgroundColor: ds.colors.primary }
          : { backgroundColor: ds.colors.card, borderColor: ds.colors.border },
      ]}
    >
      {mine ? null : (
        <Text variant="label" style={{ color: ds.colors['primary-ink'] }}>
          {who}
        </Text>
      )}
      <Text variant="body" style={ink}>
        {m.body}
      </Text>
      <Text variant="caption" tone={mine ? undefined : 'muted'} style={ink}>
        {when}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  gap: { gap: 12 },
  bubble: { maxWidth: '85%', paddingHorizontal: 14, paddingVertical: 10, gap: 4 },
  mine: { alignSelf: 'flex-end' },
  theirs: { alignSelf: 'flex-start', borderWidth: 1 },
  composer: { gap: 10, borderTopWidth: StyleSheet.hairlineWidth },
  composerRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
});
