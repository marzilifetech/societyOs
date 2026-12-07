'use client';

import { useQuery } from '@tanstack/react-query';
import { Siren } from 'lucide-react';

import { formatWhen, resolveAsyncState, type StatusTone } from '@marzi/ui-core';
import {
  AsyncState,
  Badge,
  DataTable,
  PageHeader,
  Skeleton,
  Stat,
  StatusChip,
  Text,
  type DataColumn,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { averageResolutionMinutes, resolutionMinutes, resolutionTone } from '@/lib/medical-admin';
import { sosStatusView } from '@/lib/sos';

interface SosLogEntry {
  id: string;
  residentName: string;
  flat: string;
  alertTime: string;
  resolvedAt?: string;
  acknowledgedBy?: string;
  rating?: number;
  status: 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED';
}

const minutes = (m: number) => `${m.toFixed(1)} min`;

/** What resolutionTone's three bands mean, in words — never colour alone. */
const VERDICT: Partial<Record<StatusTone, string>> = {
  success: 'Within 5 minutes',
  progress: 'Within 10 minutes',
  danger: 'Slower than 10 minutes',
};

const COLUMNS: DataColumn<SosLogEntry>[] = [
  { key: 'resident', header: 'Resident', cell: (l) => l.residentName },
  { key: 'flat', header: 'Flat', cell: (l) => l.flat },
  { key: 'time', header: 'Raised', cell: (l) => formatWhen(new Date(l.alertTime)) },
  { key: 'by', header: 'Responded', cell: (l) => l.acknowledgedBy ?? '—' },
  {
    key: 'resolution',
    header: 'Time to resolve',
    cell: (l) => {
      const m = resolutionMinutes(l);
      return m == null ? '—' : <Badge tone={resolutionTone(m)}>{minutes(m)}</Badge>;
    },
  },
  {
    key: 'rating',
    header: 'Rating',
    cell: (l) => (l.rating != null ? `${l.rating} of 5` : '—'),
  },
  {
    key: 'status',
    header: 'Status',
    cell: (l) => {
      const view = sosStatusView(l.status);
      return <StatusChip tone={view.tone}>{view.label}</StatusChip>;
    },
  },
];

export default function MedicalSosPage() {
  const query = useQuery({
    queryKey: ['sos-log'],
    queryFn: () => api.get<SosLogEntry[]>('/medical/admin/sos/log'),
    refetchInterval: 30_000,
  });
  const log = query.data ?? [];
  const average = averageResolutionMinutes(log);

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      {/* A responders setting goes here once /admin/sos/responders has a screen. */}
      <PageHeader title="Medical SOS log" description="Every medical alert, newest first." />

      {average != null ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat
            label="Average time to resolve"
            value={minutes(average)}
            hint="Across the alerts that were resolved."
          />
          <div className="flex items-center">
            <Badge tone={resolutionTone(average)}>{VERDICT[resolutionTone(average)]}</Badge>
          </div>
        </div>
      ) : null}

      <AsyncState
        state={resolveAsyncState(query)}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} height={56} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <Siren aria-hidden="true" />,
          title: 'No SOS alerts',
          body: 'Medical alerts residents raise will appear here.',
        }}
      >
        <DataTable
          caption="Medical SOS alerts"
          density="compact"
          columns={COLUMNS}
          rows={log}
          rowKey={(l) => l.id}
        />
      </AsyncState>
      <Text variant="caption" tone="muted">
        Refreshes every 30 seconds.
      </Text>
    </div>
  );
}
