'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquare, Pin, PinOff, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Badge,
  Button,
  Card,
  PageHeader,
  Pagination,
  Skeleton,
  Text,
  useConfirm,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { pageCount, postAuthor, postPhotos } from '@/lib/community';
import { formatDateTime } from '@/lib/datetime';
import { plural } from '@/lib/display';

type Post = {
  id: string;
  content: string;
  photoUrls: unknown;
  isAnonymous: boolean;
  isPinned: boolean;
  createdAt: string;
  likeCount: number;
  commentCount: number;
  resident: {
    user: { name: string | null } | null;
    flat: { block: string; number: string } | null;
  } | null;
};

// GET /community/posts returns its own page envelope (not `{ data, meta }`),
// so the total survives the API client's unwrap.
type PostPage = { posts: Post[]; total: number; page: number; limit: number };

const PAGE_SIZE = 20;

function PostCard({
  post,
  busy,
  onPin,
  onRemove,
}: {
  post: Post;
  busy: boolean;
  onPin: () => void;
  onRemove: () => void;
}) {
  const by = postAuthor(post);
  const photos = postPhotos(post.photoUrls);
  return (
    <Card padding="md" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col">
          <Text variant="bodyStrong">{by.name}</Text>
          <Text variant="caption" tone="muted">
            {[by.flat, formatDateTime(post.createdAt)].filter(Boolean).join(' · ')}
          </Text>
        </div>
        {post.isPinned ? (
          <Badge tone="warning">
            <span className="inline-flex items-center gap-1">
              <Pin aria-hidden="true" className="size-3.5" /> Pinned
            </span>
          </Badge>
        ) : null}
      </div>

      <Text className="whitespace-pre-line">{post.content}</Text>

      {photos.length ? (
        <ul className="flex flex-wrap gap-2" aria-label={plural(photos.length, 'photo')}>
          {photos.map((url, i) => (
            <li key={url}>
              <a href={url} target="_blank" rel="noopener noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={url}
                  alt={`Photo ${i + 1} of ${photos.length}, opens in a new tab`}
                  className="size-24 rounded-control bg-muted object-cover"
                />
              </a>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Text variant="caption" tone="muted">
          {plural(post.likeCount, 'reaction')} · {plural(post.commentCount, 'comment')}
        </Text>
        <div className="flex gap-2">
          <Button
            size="sm"
            tone="outline"
            icon={post.isPinned ? <PinOff /> : <Pin />}
            disabled={busy}
            onPress={onPin}
          >
            {post.isPinned ? 'Unpin' : 'Pin'}
          </Button>
          <Button size="sm" tone="destructive" icon={<Trash2 />} disabled={busy} onPress={onRemove}>
            Remove
          </Button>
        </div>
      </div>
    </Card>
  );
}

export default function CommunityPage() {
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);

  // The page used to load the first 20 posts and nothing more.
  const query = useQuery({
    queryKey: ['admin-community-posts', page],
    queryFn: () => api.get<PostPage>(`/community/posts?page=${page}&limit=${PAGE_SIZE}`),
    placeholderData: keepPreviousData,
  });
  const posts = query.data?.posts ?? [];
  const total = query.data?.total ?? 0;

  const pin = useMutation({
    mutationFn: ({ id, isPinned }: { id: string; isPinned: boolean }) =>
      api.patch(`/community/posts/${id}/pin`, { isPinned }),
    onSuccess: (_, { isPinned }) => {
      void qc.invalidateQueries({ queryKey: ['admin-community-posts'] });
      toast.success(isPinned ? 'Post pinned' : 'Post unpinned');
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/community/posts/${id}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-community-posts'] });
      toast.success('Post removed');
    },
    onError: (err: Error) => toast.error(err.message || 'Not removed. Please try again.'),
  });

  async function confirmRemove(post: Post) {
    const ok = await confirm({
      title: 'Remove this post?',
      body: `Residents stop seeing ${
        post.isAnonymous ? 'this anonymous post' : `${postAuthor(post).name}’s post`
      } and its comments.`,
      confirmLabel: 'Remove post',
      destructive: true,
    });
    if (ok) remove.mutate(post.id);
  }

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      {confirmDialog}
      <PageHeader
        title="Community board"
        description={
          query.data
            ? `${plural(total, 'post')} from residents. Pin what everyone should see; remove what breaks the rules.`
            : 'Posts from residents. Pin what everyone should see; remove what breaks the rules.'
        }
      />

      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => posts.length === 0 })}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} height={140} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <MessageSquare aria-hidden="true" />,
          title: 'No posts yet',
          body: 'What residents share on the community board will appear here.',
        }}
      >
        <ul className="flex flex-col gap-3">
          {posts.map((post) => (
            <li key={post.id}>
              <PostCard
                post={post}
                busy={pin.isPending || remove.isPending}
                onPin={() => pin.mutate({ id: post.id, isPinned: !post.isPinned })}
                onRemove={() => void confirmRemove(post)}
              />
            </li>
          ))}
        </ul>
      </AsyncState>

      {total > PAGE_SIZE ? (
        <Pagination
          page={page}
          pageCount={pageCount(total, PAGE_SIZE)}
          onPageChange={setPage}
          accessibilityLabel="Pages of posts"
        />
      ) : null}
    </div>
  );
}
