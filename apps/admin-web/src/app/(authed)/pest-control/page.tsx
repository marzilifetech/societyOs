'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bug, Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Button,
  ChipGroup,
  DataTable,
  DateField,
  Dialog,
  PageHeader,
  Select,
  Skeleton,
  StatusChip,
  Text,
  TextField,
  useConfirm,
  type DataColumn,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { formatDateTime, toDateTimeLocalValue } from '@/lib/datetime';
import { humanizeEnum } from '@/lib/display';
import {
  EMPTY_PEST_JOB,
  isOpen,
  PEST_STATUSES,
  PEST_TYPES,
  pestJobErrors,
  pestJobPayload,
  pestStatusView,
  type PestJobForm,
} from '@/lib/pest-control';
import { useUrlState } from '@/lib/url-state';

// The backend PestControlSchedule.
type PestControl = {
  id: string;
  type: string;
  scheduledAt: string;
  areas: string[];
  notes?: string | null;
  status: string;
  createdAt: string;
};

const FILTERS = ['ALL', ...PEST_STATUSES] as const;
type Filter = (typeof FILTERS)[number];

function ScheduleDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<PestJobForm>(EMPTY_PEST_JOB);
  const [tried, setTried] = useState(false);
  const set = <K extends keyof PestJobForm>(key: K, value: PestJobForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));
  const errors = pestJobErrors(form);
  const shown = tried ? errors : {};

  const create = useMutation({
    mutationFn: () => api.post('/pest-control', pestJobPayload(form)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-pest-control'] });
      toast.success('Pest control scheduled');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Not scheduled. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      title="Schedule pest control"
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button
            loading={create.isPending}
            onPress={() => {
              setTried(true);
              if (!Object.keys(errors).length) create.mutate();
            }}
          >
            Schedule
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Select
          label="Treatment"
          value={form.type}
          onChange={(v) => set('type', v)}
          options={PEST_TYPES.map((t) => ({ value: t, label: humanizeEnum(t) }))}
        />
        <DateField
          mode="datetime"
          label="When"
          hint="Society time."
          value={form.when}
          onChangeText={(v) => set('when', v)}
          min={toDateTimeLocalValue(new Date())}
          error={shown.when}
        />
        <TextField
          label="Areas"
          hint="Separate them with commas, like Basement, Gardens."
          value={form.areas}
          onChangeText={(v) => set('areas', v)}
          error={shown.areas}
        />
        <TextField
          label="Notes for residents (optional)"
          multiline
          rows={3}
          maxLength={500}
          value={form.notes}
          onChangeText={(v) => set('notes', v)}
          placeholder="Keep windows shut for two hours afterwards."
        />
      </div>
    </Dialog>
  );
}

export default function PestControlPage() {
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [filter, setFilter] = useUrlState<Filter>('status', 'ALL', FILTERS);
  const [scheduling, setScheduling] = useState(false);

  const query = useQuery({
    queryKey: ['admin-pest-control'],
    queryFn: () => api.get<PestControl[]>('/admin/pest-control'),
  });
  const all = query.data ?? [];
  const rows = filter === 'ALL' ? all : all.filter((j) => j.status === filter);
  const countFor = (s: Filter) =>
    s === 'ALL' ? all.length : all.filter((j) => j.status === s).length;

  const close = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'complete' | 'cancel' }) =>
      api.patch(`/pest-control/${id}/${action}`, {}),
    onSuccess: (_, { action }) => {
      void qc.invalidateQueries({ queryKey: ['admin-pest-control'] });
      toast.success(action === 'complete' ? 'Marked as done' : 'Cancelled');
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  async function confirmClose(job: PestControl, action: 'complete' | 'cancel') {
    const what = `${humanizeEnum(job.type)} treatment, ${formatDateTime(job.scheduledAt)}`;
    const ok = await confirm(
      action === 'complete'
        ? { title: 'Mark this treatment as done?', body: `${what}.`, confirmLabel: 'Mark as done' }
        : {
            title: 'Cancel this treatment?',
            body: `${what}. This cannot be undone.`,
            confirmLabel: 'Cancel treatment',
            destructive: true,
          },
    );
    if (ok) close.mutate({ id: job.id, action });
  }

  const columns: DataColumn<PestControl>[] = [
    { key: 'type', header: 'Treatment', cell: (j) => humanizeEnum(j.type) || '—' },
    { key: 'when', header: 'When', cell: (j) => formatDateTime(j.scheduledAt) || '—' },
    {
      key: 'areas',
      header: 'Areas',
      cell: (j) => (
        <div className="flex max-w-xs flex-col gap-0.5">
          <Text variant="caption">{j.areas?.join(', ') || '—'}</Text>
          {j.notes ? (
            <Text variant="caption" tone="muted" numberOfLines={2}>
              {j.notes}
            </Text>
          ) : null}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (j) => {
        const view = pestStatusView(j.status);
        return <StatusChip tone={view.tone}>{view.label}</StatusChip>;
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      hideHeader: true,
      cell: (j) =>
        isOpen(j.status) ? (
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              size="sm"
              disabled={close.isPending}
              accessibilityLabel={`Mark the ${humanizeEnum(j.type)} treatment as done`}
              onPress={() => void confirmClose(j, 'complete')}
            >
              Mark as done
            </Button>
            <Button
              size="sm"
              tone="ghost"
              disabled={close.isPending}
              accessibilityLabel={`Cancel the ${humanizeEnum(j.type)} treatment`}
              onPress={() => void confirmClose(j, 'cancel')}
            >
              Cancel
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      {confirmDialog}
      <PageHeader
        title="Pest control"
        description="Treatments for the society’s common areas."
        actions={
          <Button icon={<Plus />} onPress={() => setScheduling(true)}>
            Schedule pest control
          </Button>
        }
      />

      <div className="flex flex-col gap-2">
        <Text variant="label">Status</Text>
        <ChipGroup<Filter>
          accessibilityLabel="Status"
          value={[filter]}
          onChange={(v) => setFilter(v[0] ?? 'ALL')}
          options={FILTERS.map((s) => {
            const label = s === 'ALL' ? 'All' : pestStatusView(s).label;
            return { value: s, label: query.data ? `${label} (${countFor(s)})` : label };
          })}
        />
      </div>

      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => rows.length === 0 })}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} height={56} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <Bug aria-hidden="true" />,
          title: filter === 'ALL' ? 'No treatments scheduled' : 'None with this status',
          body:
            filter === 'ALL'
              ? 'Schedule one, and residents see it in the app.'
              : 'Choose another status to see the rest.',
          ...(filter === 'ALL'
            ? { action: { label: 'Schedule pest control', onPress: () => setScheduling(true) } }
            : {}),
        }}
      >
        <DataTable
          caption="Pest control treatments"
          density="compact"
          columns={columns}
          rows={rows}
          rowKey={(j) => j.id}
        />
      </AsyncState>

      {scheduling ? <ScheduleDialog onClose={() => setScheduling(false)} /> : null}
    </div>
  );
}
