'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Shirt } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Button,
  ChipGroup,
  DataTable,
  DateField,
  PageHeader,
  Skeleton,
  StatusChip,
  Text,
  type DataColumn,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { formatDate } from '@/lib/datetime';
import {
  flatLabel,
  humanizeEnum,
  laundryNextStep,
  laundryStatus,
  onIstDay,
  personName,
  plural,
} from '@/lib/display';
import { useUrlState } from '@/lib/url-state';

type LaundryBooking = {
  id: string;
  date: string;
  timeSlot: string;
  type: string;
  status: string;
  createdAt: string;
  resident?: {
    user?: { name?: string | null } | null;
    flat?: { block: string; number: string } | null;
  } | null;
};

// The backend's LaundryBookingStatus. (PENDING / CONFIRMED / COMPLETED do not
// exist: every booking read as "Pending" and these tabs sent values the API
// rejects.)
const STATUSES = [
  'ALL',
  'SCHEDULED',
  'PICKED_UP',
  'IN_PROGRESS',
  'READY',
  'DELIVERED',
  'CANCELLED',
] as const;
type StatusFilter = (typeof STATUSES)[number];

export default function LaundryBookingsPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useUrlState<StatusFilter>('status', 'ALL', STATUSES);
  const [day, setDay] = useState('');

  // One request. The list is uncapped, so the counts and every filter come
  // from it; the page used to fetch it twice, once per status tab.
  const query = useQuery({
    queryKey: ['admin-laundry'],
    queryFn: () => api.get<LaundryBooking[]>('/laundry/admin/laundry/bookings'),
  });
  const all = query.data ?? [];
  // The picked day, in India time. The API has no date filter.
  const rows = all.filter(
    (b) => (status === 'ALL' || b.status === status) && (!day || onIstDay(b.date, day)),
  );
  const filtered = status !== 'ALL' || Boolean(day);

  const advance = useMutation({
    mutationFn: ({ id, next }: { id: string; next: string }) =>
      api.patch(`/laundry/admin/laundry/bookings/${id}/status`, { status: next }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-laundry'] });
      toast.success('Booking updated');
    },
    onError: (err: Error) => toast.error(err.message || 'Not updated. Please try again.'),
  });

  const countFor = (s: StatusFilter) =>
    s === 'ALL' ? all.length : all.filter((b) => b.status === s).length;

  const columns: DataColumn<LaundryBooking>[] = [
    { key: 'resident', header: 'Resident', cell: (b) => personName(b.resident) },
    { key: 'flat', header: 'Flat', cell: (b) => flatLabel(b.resident?.flat) },
    { key: 'date', header: 'Date', cell: (b) => formatDate(b.date) || '—' },
    { key: 'slot', header: 'Time', cell: (b) => b.timeSlot || '—' },
    { key: 'type', header: 'Service', cell: (b) => humanizeEnum(b.type) || '—' },
    {
      key: 'status',
      header: 'Status',
      cell: (b) => {
        const view = laundryStatus(b.status);
        return <StatusChip tone={view.tone}>{view.label}</StatusChip>;
      },
    },
    {
      key: 'action',
      header: 'Next step',
      hideHeader: true,
      cell: (b) => {
        const next = laundryNextStep(b.status);
        return next ? (
          <Button
            size="sm"
            tone="outline"
            loading={advance.isPending && advance.variables?.id === b.id}
            disabled={advance.isPending}
            accessibilityLabel={`${next.label}: ${personName(b.resident)}’s booking`}
            onPress={() => advance.mutate({ id: b.id, next: next.status })}
          >
            {next.label}
          </Button>
        ) : null;
      },
    },
  ];

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title="Laundry bookings"
        description={query.data ? plural(all.length, 'booking') : 'Laundry slots residents book.'}
      />

      <div className="flex flex-col gap-2">
        <Text variant="label">Status</Text>
        <ChipGroup<StatusFilter>
          accessibilityLabel="Status"
          value={[status]}
          onChange={(v) => setStatus(v[0] ?? 'ALL')}
          options={STATUSES.map((s) => ({
            value: s,
            label: `${s === 'ALL' ? 'All' : laundryStatus(s).label}${query.data ? ` (${countFor(s)})` : ''}`,
          }))}
        />
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <DateField label="Day" value={day} onChangeText={setDay} />
        {filtered ? (
          <Button
            tone="ghost"
            onPress={() => {
              setStatus('ALL');
              setDay('');
            }}
          >
            Clear filters
          </Button>
        ) : null}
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
          icon: <Shirt aria-hidden="true" />,
          title: filtered ? 'No bookings match' : 'No laundry bookings yet',
          body: filtered
            ? 'Clear the filters or choose another day.'
            : 'Bookings residents make will appear here.',
        }}
      >
        <DataTable
          caption="Laundry bookings"
          density="compact"
          columns={columns}
          rows={rows}
          rowKey={(b) => b.id}
        />
      </AsyncState>
    </div>
  );
}
