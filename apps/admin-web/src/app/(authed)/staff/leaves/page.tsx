'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Button,
  ChipGroup,
  DataTable,
  PageHeader,
  Skeleton,
  StatusChip,
  Text,
  useConfirm,
  type DataColumn,
} from '@marzi/ui-web';

import type { LeaveStatus } from '@societyos/api-client';

import { api } from '@/lib/api';
import { dayLabel, humanizeEnum, plural } from '@/lib/display';
import {
  filterLeaves,
  initials,
  LEAVE_FILTERS,
  leaveCounts,
  leaverToMarkAsLeft,
  leaveStatusView,
  type LeaveFilter,
} from '@/lib/staff';

type LeaveRequest = {
  id: string;
  /** The staff app's leave types, plus RESIGNATION and TERMINATION. */
  leaveType: string;
  fromDate: string;
  toDate: string;
  reason: string;
  status: LeaveStatus;
  adminNote?: string;
  staff: { id: string; name: string; role: string };
  staffId?: string;
  createdAt: string;
};

export default function StaffLeavesPage() {
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [tab, setTab] = useState<LeaveFilter>('All');

  const query = useQuery({
    queryKey: ['admin-leaves'],
    queryFn: () => api.get<LeaveRequest[]>('/admin/leaves'),
  });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['admin-leaves'] });

  const decide = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) =>
      api.patch(`/admin/leaves/${id}/${action}`, {}),
    onSuccess: (_, { action }) => {
      toast.success(action === 'approve' ? 'Leave approved' : 'Leave rejected');
      refresh();
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  const markLeft = useMutation({
    mutationFn: (staffId: string) => api.patch(`/admin/staff/${staffId}/dismiss`, {}),
    onSuccess: () => {
      toast.success('Marked as having left the society');
      refresh();
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  async function approve(leave: LeaveRequest) {
    const ok = await confirm({
      title: `Approve leave for ${leave.staff.name}?`,
      body: `${humanizeEnum(leave.leaveType)}, ${dayLabel(leave.fromDate)} to ${dayLabel(leave.toDate)}.`,
      confirmLabel: 'Approve',
    });
    if (ok) decide.mutate({ id: leave.id, action: 'approve' });
  }

  async function reject(leave: LeaveRequest) {
    const ok = await confirm({
      title: `Reject leave for ${leave.staff.name}?`,
      body: `${humanizeEnum(leave.leaveType)}, ${dayLabel(leave.fromDate)} to ${dayLabel(leave.toDate)}.`,
      confirmLabel: 'Reject',
      destructive: true,
    });
    if (ok) decide.mutate({ id: leave.id, action: 'reject' });
  }

  async function markAsLeft(staffId: string, name: string) {
    const ok = await confirm({
      title: `Mark ${name} as having left the society?`,
      body: 'Today becomes their leaving date, and their account is suspended.',
      confirmLabel: 'Mark as left',
      destructive: true,
    });
    if (ok) markLeft.mutate(staffId);
  }

  const all = query.data ?? [];
  const rows = filterLeaves(all, tab);
  const counts = leaveCounts(all);
  const busy = decide.isPending || markLeft.isPending;

  const columns: DataColumn<LeaveRequest>[] = [
    {
      key: 'staff',
      header: 'Staff member',
      cell: (l) => (
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-label text-foreground"
          >
            {initials(l.staff.name)}
          </span>
          <div className="flex flex-col">
            <Text variant="bodyStrong">{l.staff.name}</Text>
            <Text variant="caption" tone="muted">
              {humanizeEnum(l.staff.role) || '—'}
            </Text>
          </div>
        </div>
      ),
    },
    { key: 'type', header: 'Leave', cell: (l) => humanizeEnum(l.leaveType) || '—' },
    {
      key: 'dates',
      header: 'Dates',
      cell: (l) => (
        <span className="whitespace-nowrap">
          {dayLabel(l.fromDate)} – {dayLabel(l.toDate)}
        </span>
      ),
    },
    {
      key: 'reason',
      header: 'Reason',
      cell: (l) => (
        <div className="flex max-w-xs flex-col gap-0.5">
          <Text variant="caption" numberOfLines={2}>
            {l.reason || '—'}
          </Text>
          {l.status !== 'PENDING' && l.adminNote ? (
            <Text variant="caption" tone="muted" numberOfLines={2}>
              Note: {l.adminNote}
            </Text>
          ) : null}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (l) => {
        const view = leaveStatusView(l.status);
        return <StatusChip tone={view.tone}>{view.label}</StatusChip>;
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      hideHeader: true,
      cell: (l) => {
        const leaver = leaverToMarkAsLeft(l);
        return (
          <div className="flex flex-wrap gap-2">
            {l.status === 'PENDING' ? (
              <>
                <Button
                  size="sm"
                  disabled={busy}
                  accessibilityLabel={`Approve ${l.staff.name}’s leave`}
                  onPress={() => void approve(l)}
                >
                  Approve
                </Button>
                <Button
                  size="sm"
                  tone="destructive"
                  disabled={busy}
                  accessibilityLabel={`Reject ${l.staff.name}’s leave`}
                  onPress={() => void reject(l)}
                >
                  Reject
                </Button>
              </>
            ) : null}
            {leaver ? (
              <Button
                size="sm"
                tone="outline"
                disabled={busy}
                accessibilityLabel={`Mark ${l.staff.name} as having left the society`}
                onPress={() => void markAsLeft(leaver, l.staff.name)}
              >
                Mark as left
              </Button>
            ) : null}
          </div>
        );
      },
    },
  ];

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      {confirmDialog}
      <PageHeader
        title="Staff leave requests"
        description={query.data ? plural(all.length, 'request') : 'Leave staff have asked for.'}
      />
      <ChipGroup<LeaveFilter>
        accessibilityLabel="Show leave requests"
        value={[tab]}
        onChange={(v) => setTab(v[0] ?? 'All')}
        options={LEAVE_FILTERS.map((t) => ({
          value: t,
          label: `${t === 'All' ? 'All' : leaveStatusView(t).label} (${counts[t]})`,
        }))}
      />
      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => rows.length === 0 })}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} height={64} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <CalendarDays aria-hidden="true" />,
          title: tab === 'All' ? 'No leave requests yet' : 'None with this status',
          body:
            tab === 'All'
              ? 'Leave staff ask for in the staff app will appear here.'
              : 'Choose another status to see the rest.',
        }}
      >
        <DataTable
          caption="Leave requests"
          density="compact"
          columns={columns}
          rows={rows}
          rowKey={(l) => l.id}
        />
      </AsyncState>
    </div>
  );
}
