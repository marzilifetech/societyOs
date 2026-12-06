import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Fragment, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { plural } from '@marzi/ui-core';
import {
  Button,
  Card,
  Divider,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  Text,
  TextField,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import {
  FEED_KEY,
  commentsKey,
  postKey,
  postedAt,
  type CommunityPost,
} from '../../src/components/community/post';
import { PostCard } from '../../src/components/community/PostCard';
import { useLikePost } from '../../src/hooks/useLikePost';
import { api } from '../../src/lib/api';

type Comment = {
  id: string;
  content: string;
  createdAt: string;
  resident: { user?: { name?: string | null } | null; flatNumber?: string | null } | null;
};

/** The API's ceiling. It pages oldest first, so 20 hid every newer reply. */
const COMMENT_LIMIT = 100;
const MAX_COMMENT = 1000;

const back = () => (router.canGoBack() ? router.back() : router.replace('/community'));

export default function PostScreen() {
  const ds = useDesignSystem();
  const toast = useToast();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isLiked, like } = useLikePost();
  const [draft, setDraft] = useState('');

  const post = useQuery<CommunityPost>({
    queryKey: postKey(id),
    queryFn: () => api.get<CommunityPost>(`/community/posts/${id}`),
    enabled: !!id,
  });
  const comments = useQuery<Comment[]>({
    queryKey: commentsKey(id),
    queryFn: () => api.get<Comment[]>(`/community/posts/${id}/comments?limit=${COMMENT_LIMIT}`),
    enabled: !!id,
  });

  const send = useMutation<unknown, Error, string>({
    mutationFn: (content) => api.post(`/community/posts/${id}/comments`, { content }),
    onSuccess: () => {
      setDraft('');
      toast.show({ tone: 'success', message: 'Comment posted.' });
      void qc.invalidateQueries({ queryKey: commentsKey(id) });
      void qc.invalidateQueries({ queryKey: postKey(id) });
      void qc.invalidateQueries({ queryKey: FEED_KEY });
    },
    onError: (err) =>
      toast.show({ tone: 'danger', message: `Not sent. ${err.message || 'Please try again.'}` }),
  });

  const submit = () => {
    const content = draft.trim();
    if (!content || send.isPending) return;
    send.mutate(content);
  };

  let thread;
  if (comments.isPending) {
    thread = <Skeleton height={120} radius={radiusRoles.card} />;
  } else if (comments.isError && !comments.data) {
    thread = (
      <ErrorState
        body="Comments could not be loaded. Please try again."
        onRetry={() => void comments.refetch()}
      />
    );
  } else if (comments.data.length === 0) {
    thread = (
      <Text variant="body" tone="muted">
        No comments yet. Be the first to reply.
      </Text>
    );
  } else {
    thread = (
      <Card padding="none">
        {comments.data.map((c, i) => (
          <Fragment key={c.id}>
            {i > 0 ? <Divider /> : null}
            <View style={[styles.comment, { padding: ds.sizes.cardPadding }]}>
              <Text variant="bodyStrong">{c.resident?.user?.name?.trim() || 'A neighbour'}</Text>
              <Text variant="caption" tone="muted">
                {[c.resident?.flatNumber, postedAt(c.createdAt)].filter(Boolean).join(' · ')}
              </Text>
              <Text variant="body">{c.content}</Text>
            </View>
          </Fragment>
        ))}
      </Card>
    );
  }

  let body;
  if (post.isPending) {
    body = <Skeleton height={200} radius={radiusRoles.card} />;
  } else if (post.isError && !post.data) {
    body = (
      <ErrorState
        body="This post could not be loaded. Please try again."
        onRetry={() => void post.refetch()}
      />
    );
  } else {
    const count = comments.data?.length ?? post.data._count?.comments ?? 0;
    body = (
      <>
        <PostCard
          post={post.data}
          liked={isLiked(post.data.id)}
          onLike={() => like(post.data.id)}
        />
        <View style={styles.section}>
          <Text variant="overline" tone="muted">
            {`Comments (${count})`}
          </Text>
          {thread}
          {comments.data && comments.data.length >= COMMENT_LIMIT ? (
            <Text variant="caption" tone="muted">
              {`Showing the first ${plural(COMMENT_LIMIT, 'comment')}.`}
            </Text>
          ) : null}
        </View>
      </>
    );
  }

  return (
    <Screen
      header={<ScreenHeader variant="compact" title="Post" onBack={back} />}
      footer={
        post.data ? (
          <View style={styles.composer}>
            <TextField
              label="Write a comment"
              value={draft}
              onChangeText={setDraft}
              placeholder="Be kind and keep it about the society."
              multiline
              lines={2}
              maxLength={MAX_COMMENT}
            />
            <Button
              icon="send"
              fullWidth
              accessibilityLabel="Send comment"
              loading={send.isPending}
              disabled={send.isPending}
              onPress={submit}
            >
              Send
            </Button>
          </View>
        ) : undefined
      }
      onRefresh={() => {
        void post.refetch();
        void comments.refetch();
      }}
      refreshing={post.isRefetching || comments.isRefetching}
    >
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  comment: { gap: 4 },
  section: { gap: 8 },
  composer: { gap: 8 },
});
