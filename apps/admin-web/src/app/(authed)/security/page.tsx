'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardList, Shield } from 'lucide-react';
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
  Skeleton,
  StatusChip,
  Tabs,
  Text,
  TextField,
  type DataColumn,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { formatDate, formatTime } from '@/lib/datetime';
import { durationLabel, flatLabel, humanizeEnum, personName } from '@/lib/display';
import {
  incidentStatusView,
  incidentSteps,
  resolutionError,
  roundStatusView,
  SEVERITIES,
  severityView,
} from '@/lib/security';

type Incident = {
  id: string;
  type: string;
  description: string;
  severity: string;
  status: string;
  location?: string | null;
  resolvedAt?: string | null;
  resolution?: string | null;
  createdAt: string;
  // Looked up by the backend: reportedBy is a bare user id with no relation.
  reporter?: { name: string | null; flat: { block: string; number: string } | null } | null;
};

type PatrolRound = {
  id: string;
  status: string;
  startedAt: string;
  completedAt?: string | null;
  durationMin?: number | null;
  notes?: string | null;
  // The name is on the user; StaffMember has no name of its own.
  staff?: { designation?: string; user?: { name: string | null } | null } | null;
};

type Tab = 'incidents' | 'rounds';
type Severity = 'ALL' | (typeof SEVERITIES)[number];
type Update = { id: string; status: string; resolution?: string };

function ResolveDialog({
  incident,
  saving,
  onSave,
  onClose,
}: {
  incident: Incident;
  saving: boolean;
  onSave: (resolution: string) => void;
  onClose: () => void;
}) {
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const error = resolutionError(note);
  return (
    <Dialog
      open
      onClose={onClose}
      title="Resolve this incident?"
      description={`${humanizeEnum(incident.type)} reported ${formatDate(incident.createdAt)}.`}
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button
            loading={saving}
            onPress={() => {
              setTried(true);
              if (!error) onSave(note.trim());
            }}
          >
            Resolve
          </Button>
        </>
      }
    >
      <TextField
        label="What was done"
        multiline
        rows={3}
        maxLength={500}
        value={note}
        onChangeText={setNote}
        error={tried ? error : undefined}
      />
    </Dialog>
  );
}

function Incidents() {
  const qc = useQueryClient();
  const [severity, setSeverity] = useState<Severity>('ALL');
  const [resolving, setResolving] = useState<Incident | null>(null);

  // One request. The page sent ?severity=, which the API ignores (it filters
  // by status), so the severity chips never filtered anything.
  const query = useQuery({
    queryKey: ['admin-incidents'],
    queryFn: () => api.get<Incident[]>('/security/incidents'),
  });
  const all = query.data ?? [];
  const rows = severity === 'ALL' ? all : all.filter((i) => i.severity === severity);

  const update = useMutation({
    // `resolution` is the API's field. The page sent `resolvedNote`, which it
    // dropped, so no resolution note was ever saved.
    mutationFn: ({ id, status, resolution }: Update) =>
      api.patch(`/security/incidents/${id}`, { status, ...(resolution ? { resolution } : {}) }),
    onSuccess: (_, { status }) => {
      void qc.invalidateQueries({ queryKey: ['admin-incidents'] });
      toast.success(status === 'RESOLVED' ? 'Incident resolved' : 'Marked as investigating');
      setResolving(null);
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  const columns: DataColumn<Incident>[] = [
    {
      key: 'reporter',
      header: 'Reported by',
      cell: (i) => (
        <div className="flex flex-col">
          <Text variant="bodyStrong">{personName(i.reporter)}</Text>
          <Text variant="caption" tone="muted">
            {flatLabel(i.reporter?.flat)}
          </Text>
        </div>
      ),
    },
    {
      key: 'what',
      header: 'What happened',
      cell: (i) => (
        <div className="flex max-w-sm flex-col gap-0.5">
          <Text variant="bodyStrong">{humanizeEnum(i.type) || '—'}</Text>
          <Text variant="caption" numberOfLines={2}>
            {i.description}
          </Text>
          {i.location ? (
            <Text variant="caption" tone="muted">
              At {i.location}
            </Text>
          ) : null}
          {i.resolution ? (
            <Text variant="caption" tone="muted" numberOfLines={2}>
              Done: {i.resolution}
            </Text>
          ) : null}
        </div>
      ),
    },
    {
      key: 'severity',
      header: 'Severity',
      cell: (i) => {
        const view = severityView(i.severity);
        return <StatusChip tone={view.tone}>{view.label}</StatusChip>;
      },
    },
    {
      key: 'status',
      header: 'Status',
      cell: (i) => {
        const view = incidentStatusView(i.status);
        return <StatusChip tone={view.tone}>{view.label}</StatusChip>;
      },
    },
    { key: 'date', header: 'Reported', cell: (i) => formatDate(i.createdAt) || '—' },
    {
      key: 'actions',
      header: 'Actions',
      hideHeader: true,
      cell: (i) => {
        const steps = incidentSteps(i.status);
        if (!steps.length) return null;
        return (
          <div className="flex flex-wrap justify-end gap-2">
            {steps.includes('investigate') ? (
              <Button
                size="sm"
                tone="outline"
                disabled={update.isPending}
                accessibilityLabel={`Mark the ${humanizeEnum(i.type)} incident as investigating`}
                onPress={() => update.mutate({ id: i.id, status: 'INVESTIGATING' })}
              >
                Investigating
              </Button>
            ) : null}
            <Button
              size="sm"
              disabled={update.isPending}
              accessibilityLabel={`Resolve the ${humanizeEnum(i.type)} incident`}
              onPress={() => setResolving(i)}
            >
              Resolve
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Text variant="label">Severity</Text>
        <ChipGroup<Severity>
          accessibilityLabel="Severity"
          value={[severity]}
          onChange={(v) => setSeverity(v[0] ?? 'ALL')}
          options={(['ALL', ...SEVERITIES] as Severity[]).map((s) => {
            const label = s === 'ALL' ? 'All' : severityView(s).label;
            const n = s === 'ALL' ? all.length : all.filter((i) => i.severity === s).length;
            return { value: s, label: query.data ? `${label} (${n})` : label };
          })}
        />
      </div>
      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => rows.length === 0 })}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((n) => (
              <Skeleton key={n} height={64} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <Shield aria-hidden="true" />,
          title: severity === 'ALL' ? 'No incidents reported' : 'None at this severity',
          body:
            severity === 'ALL'
              ? 'Incidents guards and residents report will appear here.'
              : 'Choose another severity to see the rest.',
        }}
      >
        <DataTable
          caption="Security incidents"
          density="compact"
          columns={columns}
          rows={rows}
          rowKey={(i) => i.id}
        />
      </AsyncState>
      {resolving ? (
        <ResolveDialog
          incident={resolving}
          saving={update.isPending}
          onSave={(resolution) =>
            update.mutate({ id: resolving.id, status: 'RESOLVED', resolution })
          }
          onClose={() => setResolving(null)}
        />
      ) : null}
    </div>
  );
}

const ROUND_COLUMNS: DataColumn<PatrolRound>[] = [
  {
    key: 'staff',
    header: 'Guard',
    cell: (r) => (
      <div className="flex flex-col">
        <Text variant="bodyStrong">{personName(r.staff?.user)}</Text>
        {r.staff?.designation ? (
          <Text variant="caption" tone="muted">
            {r.staff.designation}
          </Text>
        ) : null}
      </div>
    ),
  },
  { key: 'day', header: 'Day', cell: (r) => formatDate(r.startedAt) || '—' },
  { key: 'start', header: 'Started', cell: (r) => formatTime(r.startedAt) || '—' },
  { key: 'end', header: 'Finished', cell: (r) => formatTime(r.completedAt) || '—' },
  { key: 'length', header: 'Took', cell: (r) => durationLabel(r.durationMin) },
  {
    key: 'status',
    header: 'Status',
    cell: (r) => {
      const view = roundStatusView(r.status);
      return <StatusChip tone={view.tone}>{view.label}</StatusChip>;
    },
  },
  {
    key: 'notes',
    header: 'Notes',
    cell: (r) => (
      <Text variant="caption" numberOfLines={2} className="max-w-xs">
        {r.notes || '—'}
      </Text>
    ),
  },
];

function Rounds() {
  const [day, setDay] = useState('');
  const query = useQuery({
    queryKey: ['admin-patrol-rounds', day],
    queryFn: () => api.get<PatrolRound[]>(`/security/rounds${day ? `?date=${day}` : ''}`),
  });
  const rows = query.data ?? [];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end gap-4">
        <DateField
          label="Day"
          hint={day ? undefined : 'Showing the latest 50 rounds.'}
          value={day}
          onChangeText={setDay}
        />
        {day ? (
          <Button tone="ghost" onPress={() => setDay('')}>
            Show the latest
          </Button>
        ) : null}
      </div>
      <AsyncState
        state={resolveAsyncState(query)}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((n) => (
              <Skeleton key={n} height={56} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <ClipboardList aria-hidden="true" />,
          title: day ? 'No rounds that day' : 'No patrol rounds yet',
          body: day ? 'Choose another day.' : 'Rounds guards walk will appear here.',
        }}
      >
        <DataTable
          caption="Patrol rounds"
          density="compact"
          columns={ROUND_COLUMNS}
          rows={rows}
          rowKey={(r) => r.id}
        />
      </AsyncState>
    </div>
  );
}

export default function SecurityPage() {
  const [tab, setTab] = useState<Tab>('incidents');
  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader title="Security" description="Incidents reported, and the rounds guards walk." />
      <Tabs<Tab>
        accessibilityLabel="Security"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'incidents', label: 'Incidents', content: <Incidents /> },
          { value: 'rounds', label: 'Patrol rounds', content: <Rounds /> },
        ]}
      />
    </div>
  );
}
