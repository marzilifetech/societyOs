'use client';

import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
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
  Select,
  Skeleton,
  StatusChip,
  Text,
  useConfirm,
  type DataColumn,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { dayLabel, humanizeEnum } from '@/lib/display';
import {
  assignStatus,
  canAssign,
  canComplete,
  countLabel,
  hasNextPage,
  housekeepingStatusView,
} from '@/lib/housekeeping';

type HousekeepingBooking = {
  id: string;
  type: string;
  scheduledAt: string | null;
  status: string;
  staffId?: string | null;
  staffName?: string | null;
  resident?: { name: string | null; unit?: { flatNumber: string | null } } | null;
};

type StaffOption = { id: string; name: string | null; designation?: string; isActive?: boolean };

const FILTERS = ['ALL', 'PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED'] as const;
type Filter = (typeof FILTERS)[number];
/** The ones worth a count: what is still to do. */
const COUNTED = ['PENDING', 'CONFIRMED', 'IN_PROGRESS'] as const;
const PAGE_SIZE = 20;
/** The API's own ceiling per request. */
const COUNT_CAP = 100;
/** A Select needs a value for "nobody". */
const NOBODY = 'NOBODY';

const list = (params: Record<string, string>) =>
  // The society's bookings, not the admin's own household's.
  api.get<HousekeepingBooking[]>(
    `/housekeeping?${new URLSearchParams({ scope: 'all', ...params }).toString()}`,
  );

function AssignDialog({ booking, onClose }: { booking: HousekeepingBooking; onClose: () => void }) {
  const qc = useQueryClient();
  const [staffId, setStaffId] = useState(booking.staffId ?? NOBODY);
  const staff = useQuery({
    queryKey: ['admin-staff'],
    queryFn: () => api.get<StaffOption[]>('/admin/staff'),
  });
  const active = (staff.data ?? []).filter((s) => s.isActive !== false);

  const assign = useMutation({
    mutationFn: () =>
      api.patch(`/housekeeping/${booking.id}/status`, {
        status: assignStatus(booking.status),
        ...(staffId !== NOBODY ? { staffId } : {}),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['housekeeping'] });
      toast.success(staffId !== NOBODY ? 'Staff assigned' : 'Booking confirmed');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      title="Assign staff"
      description={[
        booking.resident?.name,
        booking.resident?.unit?.flatNumber,
        humanizeEnum(booking.type),
      ]
        .filter(Boolean)
        .join(' · ')}
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button loading={assign.isPending} onPress={() => assign.mutate()}>
            {booking.status === 'PENDING' ? 'Confirm and assign' : 'Assign'}
          </Button>
        </>
      }
    >
      <Select
        label="Staff member"
        value={staffId}
        onChange={setStaffId}
        disabled={staff.isLoading}
        hint={staff.isError ? 'Staff could not be loaded. Close and try again.' : undefined}
        options={[
          {
            value: NOBODY,
            label: booking.status === 'PENDING' ? 'Confirm without assigning' : 'Nobody yet',
          },
          ...active.map((s) => ({
            value: s.id,
            label: `${s.name ?? 'Unnamed'}${s.designation ? ` · ${s.designation}` : ''}`,
          })),
        ]}
      />
    </Dialog>
  );
}

export default function HousekeepingPage() {
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [page, setPage] = useState(1);
  const [assigning, setAssigning] = useState<HousekeepingBooking | null>(null);

  // Counts for what is still to do, one capped fetch per status. They came
  // from the first page of 20, so every figure topped out at 20.
  const counts = useQueries({
    queries: COUNTED.map((s) => ({
      queryKey: ['housekeeping', 'count', s],
      queryFn: () => list({ status: s, limit: String(COUNT_CAP) }),
      select: (rows: HousekeepingBooking[]) => rows.length,
    })),
  });
  const countFor = (s: Filter): string | null => {
    const i = (COUNTED as readonly string[]).indexOf(s);
    const n = i >= 0 ? counts[i]?.data : undefined;
    return n === undefined ? null : countLabel(n, COUNT_CAP);
  };

  const query = useQuery({
    queryKey: ['housekeeping', 'list', filter, page],
    queryFn: () =>
      list({
        ...(filter !== 'ALL' ? { status: filter } : {}),
        page: String(page),
        limit: String(PAGE_SIZE),
      }),
  });
  const rows = query.data ?? [];

  const complete = useMutation({
    mutationFn: (id: string) => api.patch(`/housekeeping/${id}/status`, { status: 'COMPLETED' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['housekeeping'] });
      toast.success('Marked as done');
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  async function confirmComplete(b: HousekeepingBooking) {
    const ok = await confirm({
      title: `Mark ${b.resident?.name ?? 'this'}’s booking as done?`,
      body: `${humanizeEnum(b.type)}, ${dayLabel(b.scheduledAt)}.`,
      confirmLabel: 'Mark as done',
    });
    if (ok) complete.mutate(b.id);
  }

  const columns: DataColumn<HousekeepingBooking>[] = [
    {
      key: 'resident',
      header: 'Resident',
      cell: (b) => (
        <div className="flex flex-col">
          <Text variant="bodyStrong">{b.resident?.name ?? '—'}</Text>
          {b.resident?.unit?.flatNumber ? (
            <Text variant="caption" tone="muted">
              {b.resident.unit.flatNumber}
            </Text>
          ) : null}
        </div>
      ),
    },
    { key: 'type', header: 'Service', cell: (b) => humanizeEnum(b.type) || '—' },
    { key: 'when', header: 'Day', cell: (b) => dayLabel(b.scheduledAt) },
    {
      key: 'status',
      header: 'Status',
      cell: (b) => {
        const view = housekeepingStatusView(b.status);
        return <StatusChip tone={view.tone}>{view.label}</StatusChip>;
      },
    },
    { key: 'staff', header: 'Staff', cell: (b) => b.staffName ?? '—' },
    {
      key: 'actions',
      header: 'Actions',
      hideHeader: true,
      cell: (b) => (
        <div className="flex flex-wrap justify-end gap-2">
          {canAssign(b.status) ? (
            <Button
              size="sm"
              tone="outline"
              accessibilityLabel={`Assign staff to ${b.resident?.name ?? 'this'} booking`}
              onPress={() => setAssigning(b)}
            >
              {b.staffId ? 'Reassign' : 'Assign'}
            </Button>
          ) : null}
          {canComplete(b.status) ? (
            <Button
              size="sm"
              loading={complete.isPending && complete.variables === b.id}
              disabled={complete.isPending}
              accessibilityLabel={`Mark ${b.resident?.name ?? 'this'} booking as done`}
              onPress={() => void confirmComplete(b)}
            >
              Mark as done
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6 p-6 lg:p-8">
      {confirmDialog}
      <PageHeader
        title="Housekeeping"
        description="Cleaning residents book, and who is doing it."
      />

      <div className="flex flex-col gap-2">
        <Text variant="label">Status</Text>
        <ChipGroup<Filter>
          accessibilityLabel="Status"
          value={[filter]}
          onChange={(v) => {
            setFilter(v[0] ?? 'ALL');
            setPage(1);
          }}
          options={FILTERS.map((s) => {
            const count = countFor(s);
            const label = s === 'ALL' ? 'All' : housekeepingStatusView(s).label;
            return { value: s, label: count === null ? label : `${label} (${count})` };
          })}
        />
      </div>

      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => rows.length === 0 && page === 1 })}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} height={64} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <Sparkles aria-hidden="true" />,
          title: filter === 'ALL' ? 'No housekeeping bookings yet' : 'None with this status',
          body:
            filter === 'ALL'
              ? 'Bookings residents make will appear here.'
              : 'Choose another status to see the rest.',
        }}
      >
        <div className="flex flex-col gap-4">
          <DataTable
            caption="Housekeeping bookings"
            density="compact"
            columns={columns}
            rows={rows}
            rowKey={(b) => b.id}
            empty={<Text tone="muted">No more bookings.</Text>}
          />
          {page > 1 || hasNextPage(rows.length, PAGE_SIZE) ? (
            <nav aria-label="Pages" className="flex items-center justify-between gap-4">
              <Button
                tone="outline"
                icon={<ChevronLeft />}
                disabled={page <= 1}
                onPress={() => setPage((p) => p - 1)}
              >
                Previous
              </Button>
              <Text tone="muted" aria-live="polite">
                Page {page}
              </Text>
              <Button
                tone="outline"
                icon={<ChevronRight />}
                disabled={!hasNextPage(rows.length, PAGE_SIZE)}
                onPress={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </nav>
          ) : null}
        </div>
      </AsyncState>

      {assigning ? <AssignDialog booking={assigning} onClose={() => setAssigning(null)} /> : null}
    </div>
  );
}
