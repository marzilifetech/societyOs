'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { MessageSquare, Star } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { feedbackState, flatLabel, humanizeEnum, personName, plural } from '@/lib/display';

type Feedback = {
  id: string;
  subject?: string;
  message: string;
  rating?: number;
  category?: string;
  status: 'SUBMITTED' | 'ACKNOWLEDGED' | 'RESOLVED';
  isAnonymous?: boolean;
  createdAt: string;
  // As GET /feedback/admin/feedback returns it (null for anonymous feedback).
  resident?: {
    user?: { name: string | null } | null;
    flat?: { block: string; number: string } | null;
  } | null;
};

export default function FeedbackPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<'ALL' | 'PENDING' | 'REVIEWED'>('ALL');

  const {
    data: feedbacks,
    isLoading,
    isError,
    refetch,
  } = useQuery<Feedback[]>({
    queryKey: ['admin-feedback'],
    queryFn: () => api.get<Feedback[]>('/feedback/admin/feedback'),
  });

  const reviewMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/feedback/admin/feedback/${id}/review`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-feedback'] });
      toast.success('Marked as reviewed');
    },
    onError: (err: Error) => toast.error(err.message ?? 'Failed to mark as reviewed'),
  });

  const filtered =
    feedbacks?.filter((f) => {
      if (filter === 'PENDING') return !feedbackState(f.status).reviewed;
      if (filter === 'REVIEWED') return feedbackState(f.status).reviewed;
      return true;
    }) ?? [];

  const pending = feedbacks?.filter((f) => !feedbackState(f.status).reviewed).length ?? 0;
  const reviewed = feedbacks?.filter((f) => feedbackState(f.status).reviewed).length ?? 0;

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Feedback</h1>
        <p className="mt-1 text-sm text-gray-500">
          {plural(feedbacks?.length ?? 0, 'submission')} · {pending} pending review
        </p>
      </div>

      <div className="mb-6 flex gap-2">
        {(['ALL', 'PENDING', 'REVIEWED'] as const).map((f) => {
          const count =
            f === 'ALL' ? (feedbacks?.length ?? 0) : f === 'PENDING' ? pending : reviewed;
          return (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={cn(
                'flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
                filter === f
                  ? 'border-primary-500 bg-primary-500 text-white'
                  : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300',
              )}
            >
              {f === 'ALL' ? 'All' : f.charAt(0) + f.slice(1).toLowerCase()}
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-xs font-semibold',
                  filter === f ? 'bg-white text-primary-600' : 'bg-gray-100 text-gray-600',
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {isLoading && <div className="py-16 text-center text-gray-400">Loading…</div>}
      {isError && (
        <ErrorState
          onRetry={refetch}
          message="Feedback couldn't be loaded. Your data is safe — please try again."
        />
      )}

      {!isLoading && !isError && filtered.length === 0 && (
        <div className="flex flex-col items-center rounded-2xl border border-gray-200 bg-white py-16 text-center">
          <MessageSquare className="mb-3 h-10 w-10 text-gray-300" />
          <p className="font-medium text-gray-500">No feedback yet</p>
          <p className="mt-1 text-sm text-gray-400">
            Resident feedback submissions will show up here.
          </p>
        </div>
      )}

      <div className="space-y-3">
        {filtered.map((fb) => (
          <div key={fb.id} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  {fb.category && (
                    <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-600">
                      {humanizeEnum(fb.category)}
                    </span>
                  )}
                  {fb.rating && (
                    <span className="inline-flex items-center gap-0.5 text-amber-500">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={cn(
                            'h-3.5 w-3.5',
                            i < fb.rating! ? 'fill-amber-500' : 'text-gray-300',
                          )}
                        />
                      ))}
                    </span>
                  )}
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-1 text-xs font-medium',
                      feedbackState(fb.status).reviewed
                        ? 'bg-green-100 text-green-700'
                        : 'bg-amber-100 text-amber-700',
                    )}
                  >
                    {feedbackState(fb.status).label}
                  </span>
                </div>
                {fb.subject && <h3 className="mb-1 font-semibold text-gray-900">{fb.subject}</h3>}
                <p className="text-sm text-gray-600">{fb.message}</p>
                <div className="mt-2 flex items-center gap-3">
                  {fb.resident ? (
                    <>
                      <span className="text-xs font-medium text-gray-500">
                        {personName(fb.resident, 'Resident')}
                      </span>
                      <span className="text-xs text-gray-400">{flatLabel(fb.resident.flat)}</span>
                    </>
                  ) : (
                    fb.isAnonymous && <span className="text-xs text-gray-400">Anonymous</span>
                  )}
                  <span className="text-xs text-gray-400">
                    {new Date(fb.createdAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                </div>
              </div>

              {!feedbackState(fb.status).reviewed && (
                <button
                  onClick={() => reviewMutation.mutate(fb.id)}
                  disabled={reviewMutation.isPending}
                  className="shrink-0 rounded-lg bg-primary-500 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-primary-600 disabled:opacity-50"
                >
                  Mark Reviewed
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
