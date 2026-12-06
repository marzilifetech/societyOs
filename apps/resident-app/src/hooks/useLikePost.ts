import { useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';

import { useToast } from '@marzi/ui-native';

import { swallow } from '@societyos/mobile-core';

import {
  FEED_KEY,
  mapFeedPost,
  postKey,
  type CommunityPost,
  type FeedPage,
} from '../components/community/post';
import { api } from '../lib/api';
import { useLikedPostsStore } from '../store/liked-posts.store';

type Snapshot = { feed?: InfiniteData<FeedPage>; post?: CommunityPost };

/**
 * Like a community post once from this phone. The count goes up at once in
 * the feed and on the post; a failed like goes back and says so.
 */
export function useLikePost() {
  const qc = useQueryClient();
  const toast = useToast();
  const likedIds = useLikedPostsStore((s) => s.likedIds);
  const markLiked = useLikedPostsStore((s) => s.markLiked);
  const unmarkLiked = useLikedPostsStore((s) => s.unmarkLiked);

  const bump = (by: number) => (p: CommunityPost) => ({ ...p, reactions: p.reactions + by });

  const mutation = useMutation<unknown, Error, string, Snapshot>({
    mutationFn: (id) => api.post(`/community/posts/${id}/react`, {}),
    onMutate: async (id) => {
      markLiked(id);
      void swallow(() => Haptics.selectionAsync());
      await Promise.all([
        qc.cancelQueries({ queryKey: FEED_KEY }),
        qc.cancelQueries({ queryKey: postKey(id) }),
      ]);
      const snapshot: Snapshot = {
        feed: qc.getQueryData<InfiniteData<FeedPage>>(FEED_KEY),
        post: qc.getQueryData<CommunityPost>(postKey(id)),
      };
      qc.setQueryData<InfiniteData<FeedPage>>(FEED_KEY, (d) => mapFeedPost(d, id, bump(1)));
      qc.setQueryData<CommunityPost>(postKey(id), (p) => (p ? bump(1)(p) : p));
      return snapshot;
    },
    onError: (err, id, snapshot) => {
      unmarkLiked(id);
      if (snapshot?.feed) qc.setQueryData(FEED_KEY, snapshot.feed);
      if (snapshot?.post) qc.setQueryData(postKey(id), snapshot.post);
      toast.show({ tone: 'danger', message: `Not liked. ${err.message || 'Please try again.'}` });
    },
    onSettled: (_res, _err, id) => {
      void qc.invalidateQueries({ queryKey: FEED_KEY });
      void qc.invalidateQueries({ queryKey: postKey(id) });
    },
  });

  return {
    isLiked: (id: string) => likedIds.includes(id),
    like: (id: string) => {
      if (likedIds.includes(id)) return;
      mutation.mutate(id);
    },
  };
}
