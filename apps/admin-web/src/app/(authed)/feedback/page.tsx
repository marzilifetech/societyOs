'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquare, Star } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Badge,
  Button,
  Card,
  ChipGroup,
  Dialog,
  PageHeader,
  Skeleton,
  StatusChip,
  Text,
  TextField,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/datetime';
import { flatLabel, personName } from '@/lib/display';
import { feedbackStatusView, feedbackSteps, feedbackTopic, ratingStars } from '@/lib/feedback';
import { useUrlState } from '@/lib/url-state';

type Feedback = {
  id: string;
  message: string;
  category: string;
  // A Decimal column: it arrives as a string ("4.50"), or null.
  rating: string | number | null;
  status: 'SUBMITTED' | 'ACKNOWLEDGED' | 'RESOLVED';
  isAnonymous: boolean;
  adminReply: string | null;
  createdAt: string;
  // As GET /feedback/admin/feedback returns it (null for anonymous feedback).
  resident?: {
    user?: { name: string | null } | null;
    flat?: { block: string; number: string } | null;
  } | null;
};

const FILTERS = ['ALL', 'SUBMITTED', 'ACKNOWLEDGED', 'RESOLVED'] as const;
type Filter = (typeof FILTERS)[number];

function Stars({ count }: { count: number }) {
  return (
    <span className="flex items-center gap-0.5" role="img" aria-label={`Rated ${count} out of 5`}>
      {[1, 2, 3, 4, 5].map((s) => (
        <Star
          key={s}
          aria-hidden="true"
          className={cn('size-4', s <= count ? 'fill-warning text-warning' : 'text-muted')}
        />
      ))}
    </span>
  );
}

function author(fb: Feedback): string {
  if (!fb.resident) return 'Anonymous';
  const flat = flatLabel(fb.resident.flat);
  const name = personName(fb.resident, 'A resident');
  return flat === '—' ? name : `${name} · ${flat}`;
}

/** Reply (optional) and move the item on. Residents see the reply in the app. */
function RespondDialog({ feedback, onClose }: { feedback: Feedback; onClose: () => void }) {
  const qc = useQueryClient();
  const [reply, setReply] = useState(feedback.adminReply ?? '');
  const steps = feedbackSteps(feedback.status);
  const { message } = feedbackTopic(feedback.category, feedback.message);

  const respond = useMutation({
    mutationFn: (action: 'review' | 'resolve') =>
      api.patch(`/feedback/admin/feedback/${feedback.id}/${action}`, {
        ...(reply.trim() ? { adminReply: reply.trim() } : {}),
      }),
    onSuccess: (_, action) => {
      void qc.invalidateQueries({ queryKey: ['admin-feedback'] });
      toast.success(action === 'resolve' ? 'Marked as resolved' : 'Marked as reviewed');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      title="Respond to feedback"
      description={author(feedback)}
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          {steps.review ? (
            <Button
              tone="outline"
              loading={respond.isPending && respond.variables === 'review'}
              disabled={respond.isPending}
              onPress={() => respond.mutate('review')}
            >
              Mark reviewed
            </Button>
          ) : null}
          <Button
            loading={respond.isPending && respond.variables === 'resolve'}
            disabled={respond.isPending}
            onPress={() => respond.mutate('resolve')}
          >
            Resolve
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Card variant="tinted" tint="info" padding="md">
          <Text className="whitespace-pre-line">{message}</Text>
        </Card>
        <TextField
          label="Your reply (optional)"
          multiline
          rows={4}
          maxLength={1000}
          value={reply}
          onChangeText={setReply}
          hint="The resident sees it with their feedback in the app."
        />
      </div>
    </Dialog>
  );
}

function FeedbackCard({ feedback, onRespond }: { feedback: Feedback; onRespond: () => void }) {
  const status = feedbackStatusView(feedback.status);
  const { topic, message } = feedbackTopic(feedback.category, feedback.message);
  const stars = ratingStars(feedback.rating);

  return (
    <Card padding="md" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="neutral">{topic}</Badge>
        {stars ? <Stars count={stars} /> : null}
        <StatusChip tone={status.tone}>{status.label}</StatusChip>
      </div>
      <Text className="whitespace-pre-line">{message}</Text>
      <Text variant="caption" tone="muted">
        {author(feedback)} · {formatDate(feedback.createdAt)}
      </Text>
      {feedback.adminReply ? (
        <div className="rounded-control border-l-4 border-primary bg-band-subtle px-4 py-3">
          <Text variant="label">Your reply</Text>
          <Text className="whitespace-pre-line">{feedback.adminReply}</Text>
        </div>
      ) : null}
      {feedbackSteps(feedback.status).resolve ? (
        <div>
          <Button size="sm" tone="outline" onPress={onRespond}>
            Respond
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

export default function FeedbackPage() {
  const [filter, setFilter] = useUrlState<Filter>('status', 'ALL', FILTERS);
  const [responding, setResponding] = useState<Feedback | null>(null);

  const query = useQuery({
    queryKey: ['admin-feedback'],
    queryFn: () => api.get<Feedback[]>('/feedback/admin/feedback'),
  });
  const all = query.data ?? [];
  const rows = filter === 'ALL' ? all : all.filter((f) => f.status === filter);
  const countOf = (f: Filter) =>
    f === 'ALL' ? all.length : all.filter((x) => x.status === f).length;

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title="Feedback"
        description="What residents tell the society. Reply, and they see it in the app."
      />

      <div className="flex flex-col gap-2">
        <Text variant="label">Status</Text>
        <ChipGroup<Filter>
          accessibilityLabel="Status"
          value={[filter]}
          onChange={(v) => setFilter(v[0] ?? 'ALL')}
          options={FILTERS.map((f) => ({
            value: f,
            label: `${f === 'ALL' ? 'All' : feedbackStatusView(f).label} (${countOf(f)})`,
          }))}
        />
      </div>

      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => rows.length === 0 })}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} height={120} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <MessageSquare aria-hidden="true" />,
          title: filter === 'ALL' ? 'No feedback yet' : 'None with this status',
          body:
            filter === 'ALL'
              ? 'What residents send from the app will appear here.'
              : 'Choose another status to see the rest.',
        }}
      >
        <ul className="flex flex-col gap-3">
          {rows.map((fb) => (
            <li key={fb.id}>
              <FeedbackCard feedback={fb} onRespond={() => setResponding(fb)} />
            </li>
          ))}
        </ul>
      </AsyncState>

      {responding ? (
        <RespondDialog feedback={responding} onClose={() => setResponding(null)} />
      ) : null}
    </div>
  );
}
