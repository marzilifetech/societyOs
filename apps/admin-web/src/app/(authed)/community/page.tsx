'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { MessageSquare, Pin, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/display';

type Post = {
  id: string;
  title?: string;
  content: string;
  authorName?: string;
  isPinned: boolean;
  createdAt: string;
  category?: string;
};

const FILTER_OPTIONS = ['ALL', 'PINNED'] as const;
type Filter = (typeof FILTER_OPTIONS)[number];

export default function CommunityPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const {
    data: posts,
    isLoading,
    isError,
    refetch,
  } = useQuery<Post[]>({
    queryKey: ['admin-community-posts'],
    queryFn: async () => {
      const res = await api.get<any>('/community/posts');
      // API returns { posts: [...], total, page, limit }
      const raw: any[] = Array.isArray(res) ? res : (res?.posts ?? []);
      return raw.map((p) => ({
        id: p.id,
        content: p.content,
        isPinned: p.isPinned ?? false,
        isAnonymous: p.isAnonymous ?? false,
        authorName: p.isAnonymous ? 'Anonymous' : (p.resident?.user?.name ?? null),
        createdAt: p.createdAt,
        title: p.title ?? null,
        category: p.category ?? null,
      })) as Post[];
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/community/posts/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-community-posts'] });
      toast.success('Post deleted');
      setDeletingId(null);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const pinMutation = useMutation({
    mutationFn: ({ id, isPinned }: { id: string; isPinned: boolean }) =>
      api.patch(`/community/posts/${id}/pin`, { isPinned }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-community-posts'] }),
    onError: (err: Error) => toast.error(err.message),
  });

  const filtered =
    posts?.filter((p) => filter === 'ALL' || (filter === 'PINNED' && p.isPinned)) ?? [];

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Community Board</h1>
        <p className="mt-1 text-sm text-gray-500">
          {plural(posts?.length ?? 0, 'post')} · Moderate and pin community posts
        </p>
      </div>

      <div className="mb-6 flex gap-2">
        {FILTER_OPTIONS.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={cn(
              'rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
              filter === f
                ? 'border-primary-500 bg-primary-500 text-white'
                : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300',
            )}
          >
            {f === 'ALL'
              ? `All (${posts?.length ?? 0})`
              : `Pinned (${posts?.filter((p) => p.isPinned).length ?? 0})`}
          </button>
        ))}
      </div>

      {isLoading && <div className="py-16 text-center text-gray-400">Loading…</div>}
      {isError && (
        <ErrorState
          onRetry={refetch}
          message="Community posts couldn't be loaded. Your data is safe — please try again."
        />
      )}

      {!isLoading && !isError && filtered.length === 0 && (
        <div className="flex flex-col items-center rounded-2xl border border-gray-200 bg-white py-16 text-center shadow-sm">
          <MessageSquare className="mb-3 h-10 w-10 text-gray-300" />
          <p className="text-sm font-medium text-gray-700">
            {filter === 'PINNED' ? 'No pinned posts' : 'No community posts yet'}
          </p>
          <p className="mt-1 text-xs text-gray-400">
            {filter === 'PINNED'
              ? 'Pin a post to highlight it for residents'
              : 'Posts shared by residents will appear here'}
          </p>
        </div>
      )}

      <div className="space-y-3">
        {filtered.map((post) => (
          <div key={post.id} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  {post.isPinned && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                      <Pin className="h-3 w-3" /> Pinned
                    </span>
                  )}
                  {post.category && (
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                      {post.category}
                    </span>
                  )}
                </div>
                {post.title && <h3 className="mb-1 font-semibold text-gray-900">{post.title}</h3>}
                <p className="line-clamp-3 text-sm text-gray-600">{post.content}</p>
                <div className="mt-2 flex items-center gap-3">
                  {post.authorName && (
                    <span className="text-xs text-gray-500">{post.authorName}</span>
                  )}
                  <span className="text-xs text-gray-400">
                    {new Date(post.createdAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  onClick={() => pinMutation.mutate({ id: post.id, isPinned: !post.isPinned })}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                    post.isPinned
                      ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                      : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300',
                  )}
                >
                  <Pin className="h-3.5 w-3.5" />
                  {post.isPinned ? 'Unpin' : 'Pin'}
                </button>

                {deletingId === post.id ? (
                  <div className="flex items-center gap-1">
                    <span className="text-xs text-gray-500">Confirm?</span>
                    <button
                      onClick={() => deleteMutation.mutate(post.id)}
                      disabled={deleteMutation.isPending}
                      className="rounded-lg bg-red-500 px-2 py-1 text-xs text-white hover:bg-red-600 disabled:opacity-50"
                    >
                      {deleteMutation.isPending ? 'Deleting…' : 'Delete'}
                    </button>
                    <button
                      onClick={() => setDeletingId(null)}
                      className="px-2 py-1 text-xs text-gray-500 hover:text-gray-700"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setDeletingId(post.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
