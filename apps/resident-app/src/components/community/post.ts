import type { InfiniteData } from '@tanstack/react-query';

/** A post as GET /community/posts and /community/posts/:id return it. */
export type CommunityPost = {
  id: string;
  content: string;
  reactions: number;
  isAnonymous: boolean;
  createdAt: string;
  /** null on an anonymous post: the server names nobody. */
  resident: { user?: { name?: string | null } | null; flatNumber?: string | null } | null;
  _count?: { comments: number };
};

export type FeedPage = { posts: CommunityPost[]; total: number; page: number; limit: number };

export const FEED_KEY = ['community-posts'] as const;
export const postKey = (id: string) => ['community-post', id] as const;
export const commentsKey = (id: string) => ['community-comments', id] as const;

export function authorName(post: Pick<CommunityPost, 'isAnonymous' | 'resident'>): string {
  if (post.isAnonymous) return 'Anonymous';
  return post.resident?.user?.name?.trim() || 'A neighbour';
}

export function postedAt(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** Apply a change to one post wherever the feed cache holds it. */
export function mapFeedPost(
  data: InfiniteData<FeedPage> | undefined,
  id: string,
  change: (post: CommunityPost) => CommunityPost,
): InfiniteData<FeedPage> | undefined {
  if (!data) return data;
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      posts: page.posts.map((p) => (p.id === id ? change(p) : p)),
    })),
  };
}
