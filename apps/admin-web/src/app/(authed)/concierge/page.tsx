'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ConciergeBell } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Button,
  ChipGroup,
  DataTable,
  Dialog,
  PageHeader,
  Skeleton,
  StatusChip,
  Text,
  TextField,
  type DataColumn,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { conciergeNextStep, conciergeStatusView } from '@/lib/concierge';
import { formatDate } from '@/lib/datetime';
import { flatLabel, humanizeEnum, personName, plural } from '@/lib/display';
import { useUrlState } from '@/lib/url-state';

type ConciergeRequest = {
  id: string;
  type: string;
  description?: string | null;
  status: string;
  note?: string | null;
  createdAt: string;
  resident?: {
    user?: { name?: string | null } | null;
    flat?: { block: string; number: string } | null;
  } | null;
};

const FILTERS = ['ALL', 'PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const;
type Filter = (typeof FILTERS)[number];

type Update = { id: string; status: string; note?: string };

function CompleteDialog({
  request,
  saving,
  onSave,
  onClose,
}: {
  request: ConciergeRequest;
  saving: boolean;
  onSave: (note: string) => void;
  onClose: () => void;
}) {
  const [note, setNote] = useState('');
  return (
    <Dialog
      open
      onClose={onClose}
      title="Complete this request?"
      description={`${humanizeEnum(request.type)} for ${personName(request.resident)}. They are told it is done.`}
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button loading={saving} onPress={() => onSave(note.trim())}>
            Complete
          </Button>
        </>
      }
    >
      <TextField
        label="Note for the resident (optional)"
        multiline
        rows={3}
        maxLength={500}
        value={note}
        onChangeText={setNote}
        placeholder="Tickets booked for 14 Dec, 7 pm."
      />
    </Dialog>
  );
}

export default function ConciergeRequestsPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useUrlState<Filter>('status', 'ALL', FILTERS);
  const [completing, setCompleting] = useState<ConciergeRequest | null>(null);

  // One request: the list is uncapped, so the counts and the filter come from
  // it. The page used to fetch it once per status tab as well.
  const query = useQuery({
    queryKey: ['admin-concierge'],
    queryFn: () => api.get<ConciergeRequest[]>('/concierge/admin/requests'),
  });
  const all = query.data ?? [];
  const rows = filter === 'ALL' ? all : all.filter((r) => r.status === filter);
  const countFor = (s: Filter) =>
    s === 'ALL' ? all.length : all.filter((r) => r.status === s).length;

  const update = useMutation({
    mutationFn: ({ id, status, note }: Update) =>
      api.patch(`/concierge/admin/requests/${id}/status`, { status, ...(note ? { note } : {}) }),
    onSuccess: (_, { status }) => {
      void qc.invalidateQueries({ queryKey: ['admin-concierge'] });
      toast.success(status === 'COMPLETED' ? 'Request completed' : 'Request started');
      setCompleting(null);
    },
    onError: (err: Error) => toast.error(err.message || 'Not updated. Please try again.'),
  });

  const columns: DataColumn<ConciergeRequest>[] = [
    {
      key: 'resident',
      header: 'Resident',
      cell: (r) => (
        <div className="flex flex-col">
          <Text variant="bodyStrong">{personName(r.resident)}</Text>
          <Text variant="caption" tone="muted">
            {flatLabel(r.resident?.flat)}
          </Text>
        </div>
      ),
    },
    { key: 'type', header: 'Request', cell: (r) => humanizeEnum(r.type) || '—' },
    {
      key: 'description',
      header: 'Details',
      cell: (r) => (
        <div className="flex max-w-xs flex-col gap-0.5">
          <Text variant="caption" numberOfLines={2}>
            {r.description || '—'}
          </Text>
          {r.note ? (
            <Text variant="caption" tone="muted" numberOfLines={2}>
              Note: {r.note}
            </Text>
          ) : null}
        </div>
      ),
    },
    { key: 'date', header: 'Asked', cell: (r) => formatDate(r.createdAt) || '—' },
    {
      key: 'status',
      header: 'Status',
      cell: (r) => {
        const view = conciergeStatusView(r.status);
        return <StatusChip tone={view.tone}>{view.label}</StatusChip>;
      },
    },
    {
      key: 'action',
      header: 'Next step',
      hideHeader: true,
      cell: (r) => {
        const step = conciergeNextStep(r.status);
        if (!step) return null;
        return (
          <Button
            size="sm"
            tone={step.status === 'COMPLETED' ? 'primary' : 'outline'}
            loading={update.isPending && update.variables?.id === r.id}
            disabled={update.isPending}
            accessibilityLabel={`${step.label} ${personName(r.resident)}’s request`}
            onPress={() =>
              step.status === 'COMPLETED'
                ? setCompleting(r)
                : update.mutate({ id: r.id, status: step.status })
            }
          >
            {step.label}
          </Button>
        );
      },
    },
  ];

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title="Concierge requests"
        description={query.data ? plural(all.length, 'request') : 'Errands residents ask for.'}
      />

      <div className="flex flex-col gap-2">
        <Text variant="label">Status</Text>
        <ChipGroup<Filter>
          accessibilityLabel="Status"
          value={[filter]}
          onChange={(v) => setFilter(v[0] ?? 'ALL')}
          options={FILTERS.map((s) => {
            const label = s === 'ALL' ? 'All' : conciergeStatusView(s).label;
            return { value: s, label: query.data ? `${label} (${countFor(s)})` : label };
          })}
        />
      </div>

      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => rows.length === 0 })}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} height={64} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <ConciergeBell aria-hidden="true" />,
          title: filter === 'ALL' ? 'No concierge requests yet' : 'None with this status',
          body:
            filter === 'ALL'
              ? 'Requests residents make will appear here.'
              : 'Choose another status to see the rest.',
        }}
      >
        <DataTable
          caption="Concierge requests"
          density="compact"
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
        />
      </AsyncState>

      {completing ? (
        <CompleteDialog
          request={completing}
          saving={update.isPending}
          onSave={(note) =>
            update.mutate({ id: completing.id, status: 'COMPLETED', note: note || undefined })
          }
          onClose={() => setCompleting(null)}
        />
      ) : null}
    </div>
  );
}
