import { useInfiniteQuery } from '@tanstack/react-query';
import { router } from 'expo-router';

import { radiusRoles } from '@marzi/tokens/native';
import { Button, EmptyState, ErrorState, Screen, ScreenHeader, Skeleton } from '@marzi/ui-native';

import { FEED_KEY, type FeedPage } from '../../src/components/community/post';
import { PostCard } from '../../src/components/community/PostCard';
import { useLikePost } from '../../src/hooks/useLikePost';
import { api } from '../../src/lib/api';

const PAGE_SIZE = 20;

const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));

/**
 * The community feed, newest first. Only the first 20 posts used to be
 * reachable; older ones now load on request.
 */
export default function CommunityFeedScreen() {
  const { isLiked, like } = useLikePost();

  const query = useInfiniteQuery({
    queryKey: FEED_KEY,
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      api.get<FeedPage>(`/community/posts?page=${pageParam}&limit=${PAGE_SIZE}`),
    getNextPageParam: (last) => (last.page * last.limit < last.total ? last.page + 1 : undefined),
  });

  const posts = query.data?.pages.flatMap((p) => p.posts) ?? [];
  const write = () => router.push('/community/new');

  let body;
  if (query.isPending) {
    body = [1, 2, 3].map((i) => <Skeleton key={i} height={170} radius={radiusRoles.card} />);
  } else if (query.isError && !query.data) {
    body = (
      <ErrorState
        body="Posts could not be loaded. Please try again."
        onRetry={() => void query.refetch()}
      />
    );
  } else if (posts.length === 0) {
    body = (
      <EmptyState
        icon="chatbubbles-outline"
        title="Nothing here yet"
        body="Share news, ask a question or say hello to your neighbours."
        action={{ label: 'Write a post', onPress: write }}
      />
    );
  } else {
    body = (
      <>
        {posts.map((post) => (
          <PostCard
            key={post.id}
            testID={`post-${post.id}`}
            post={post}
            liked={isLiked(post.id)}
            onLike={() => like(post.id)}
            onOpen={() => router.push(`/community/${post.id}`)}
          />
        ))}
        {query.hasNextPage ? (
          <Button
            tone="outline"
            fullWidth
            loading={query.isFetchingNextPage}
            disabled={query.isFetchingNextPage}
            onPress={() => void query.fetchNextPage()}
          >
            Show older posts
          </Button>
        ) : null}
      </>
    );
  }

  return (
    <Screen
      header={
        <ScreenHeader
          variant="large"
          title="Community"
          subtitle="News, questions and hellos from your neighbours."
          onBack={back}
        />
      }
      footer={
        posts.length > 0 ? (
          <Button icon="create-outline" fullWidth onPress={write}>
            Write a post
          </Button>
        ) : undefined
      }
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching && !query.isFetchingNextPage}
    >
      {body}
    </Screen>
  );
}
