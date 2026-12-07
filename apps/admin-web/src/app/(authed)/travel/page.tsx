'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plane } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Badge,
  Button,
  Card,
  ChipGroup,
  PageHeader,
  Skeleton,
  Stat,
  StatusChip,
  Text,
  useConfirm,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { formatDate } from '@/lib/datetime';
import { flatLabel, humanizeEnum, personName } from '@/lib/display';
import { travelCounts, travelStatusView } from '@/lib/travel';

type TravelPause = {
  id: string;
  startDate: string;
  returnDate: string;
  actualReturnDate?: string | null;
  servicesPaused: string[];
  reason?: string | null;
  status: string;
  createdAt: string;
  resident?: {
    user?: { name: string | null } | null;
    flat?: { number: string; block: string } | null;
  } | null;
};

const FILTERS = ['ALL', 'PENDING', 'ACTIVE', 'COMPLETED', 'CANCELLED'] as const;
type Filter = (typeof FILTERS)[number];

function PauseCard({
  pause,
  busy,
  onApprove,
  onReject,
}: {
  pause: TravelPause;
  busy: boolean;
  onApprove: () => void;
  onReject: () => void;
}) {
  const view = travelStatusView(pause.status);
  const name = personName(pause.resident, 'A resident');
  return (
    <Card padding="md" className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col">
          <Text variant="bodyStrong">{name}</Text>
          <Text variant="caption" tone="muted">
            {flatLabel(pause.resident?.flat)}
          </Text>
        </div>
        <StatusChip tone={view.tone}>{view.label}</StatusChip>
      </div>

      <dl className="grid grid-cols-2 gap-3">
        <div>
          <Text as="dt" variant="caption" tone="muted">
            Leaving
          </Text>
          <Text as="dd" variant="bodyStrong">
            {formatDate(pause.startDate) || '—'}
          </Text>
        </div>
        <div>
          <Text as="dt" variant="caption" tone="muted">
            {pause.actualReturnDate ? 'Came back' : 'Back on'}
          </Text>
          <Text as="dd" variant="bodyStrong">
            {formatDate(pause.actualReturnDate ?? pause.returnDate) || '—'}
          </Text>
        </div>
      </dl>

      {pause.servicesPaused.length ? (
        <div className="flex flex-col gap-2">
          <Text variant="caption" tone="muted">
            Services paused
          </Text>
          <ul className="flex flex-wrap gap-2">
            {pause.servicesPaused.map((s) => (
              <li key={s}>
                <Badge tone="neutral">{humanizeEnum(s)}</Badge>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {pause.reason ? <Text>{pause.reason}</Text> : null}

      {pause.status === 'PENDING' ? (
        <div className="flex gap-3">
          <Button
            fullWidth
            disabled={busy}
            accessibilityLabel={`Approve ${name}’s travel pause`}
            onPress={onApprove}
          >
            Approve
          </Button>
          <Button
            fullWidth
            tone="destructive"
            disabled={busy}
            accessibilityLabel={`Reject ${name}’s travel pause`}
            onPress={onReject}
          >
            Reject
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

export default function TravelPage() {
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>('ALL');

  // One request: the list is uncapped. The figures came from the filtered
  // list, so choosing "Pending" showed Active as 0.
  const query = useQuery({
    queryKey: ['admin-travel-pauses'],
    queryFn: () => api.get<TravelPause[]>('/admin/travel-pauses'),
  });
  const all = query.data ?? [];
  const rows = filter === 'ALL' ? all : all.filter((p) => p.status === filter);
  const counts = travelCounts(all);

  const decide = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) =>
      api.patch(`/admin/travel-pauses/${id}/${action}`, {}),
    onSuccess: (_, { action }) => {
      void qc.invalidateQueries({ queryKey: ['admin-travel-pauses'] });
      toast.success(action === 'approve' ? 'Travel pause approved' : 'Travel pause rejected');
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  async function reject(p: TravelPause) {
    const ok = await confirm({
      title: `Reject ${personName(p.resident, 'this resident')}’s travel pause?`,
      body: 'Their services carry on as usual while they are away.',
      confirmLabel: 'Reject',
      destructive: true,
    });
    if (ok) decide.mutate({ id: p.id, action: 'reject' });
  }

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      {confirmDialog}
      <PageHeader
        title="Travel pauses"
        description="Residents going away ask to pause their services."
      />

      {query.data ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label="Waiting for approval" value={counts.waiting} />
          <Stat label="Active" value={counts.active} />
          <Stat label="All requests" value={counts.total} />
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <Text variant="label">Status</Text>
        <ChipGroup<Filter>
          accessibilityLabel="Status"
          value={[filter]}
          onChange={(v) => setFilter(v[0] ?? 'ALL')}
          options={FILTERS.map((s) => ({
            value: s,
            label: s === 'ALL' ? 'All' : travelStatusView(s).label,
          }))}
        />
      </div>

      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => rows.length === 0 })}
        loading={
          <div className="grid gap-4 sm:grid-cols-2">
            {[1, 2].map((i) => (
              <Skeleton key={i} height={200} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <Plane aria-hidden="true" />,
          title: filter === 'ALL' ? 'No travel pauses yet' : 'None with this status',
          body:
            filter === 'ALL'
              ? 'Requests residents make before travelling will appear here.'
              : 'Choose another status to see the rest.',
        }}
      >
        <ul className="grid gap-4 sm:grid-cols-2">
          {rows.map((p) => (
            <li key={p.id}>
              <PauseCard
                pause={p}
                busy={decide.isPending}
                onApprove={() => decide.mutate({ id: p.id, action: 'approve' })}
                onReject={() => void reject(p)}
              />
            </li>
          ))}
        </ul>
      </AsyncState>
    </div>
  );
}
