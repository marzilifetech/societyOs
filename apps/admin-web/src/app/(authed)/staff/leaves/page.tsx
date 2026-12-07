'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarDays } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { useConfirm } from '@marzi/ui-web';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';

type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

type LeaveRequest = {
  id: string;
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

type TabFilter = 'ALL' | LeaveStatus;

const TABS: Array<{ key: TabFilter; label: string }> = [
  { key: 'ALL', label: 'All' },
  { key: 'PENDING', label: 'Pending' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'REJECTED', label: 'Rejected' },
];

const STATUS_META: Record<LeaveStatus, { label: string; color: string }> = {
  PENDING: { label: 'Pending', color: 'bg-amber-100 text-amber-700' },
  APPROVED: { label: 'Approved', color: 'bg-green-100 text-green-700' },
  REJECTED: { label: 'Rejected', color: 'bg-red-100 text-red-700' },
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function StaffLeavesPage() {
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [tab, setTab] = useState<TabFilter>('ALL');

  const {
    data: leaves,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['admin-leaves'],
    queryFn: () => api.get<LeaveRequest[]>('/admin/leaves'),
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/admin/leaves/${id}/approve`, {}),
    onSuccess: () => {
      toast.success('Leave approved');
      qc.invalidateQueries({ queryKey: ['admin-leaves'] });
    },
    onError: (err: any) => toast.error(err?.message ?? 'Failed to approve leave'),
  });

  const rejectMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/admin/leaves/${id}/reject`, {}),
    onSuccess: () => {
      toast.success('Leave rejected');
      qc.invalidateQueries({ queryKey: ['admin-leaves'] });
    },
    onError: (err: any) => toast.error(err?.message ?? 'Failed to reject leave'),
  });

  const dismissMutation = useMutation({
    mutationFn: (staffId: string) => api.patch(`/admin/staff/${staffId}/dismiss`, {}),
    onSuccess: () => {
      toast.success('Staff marked as left society');
      qc.invalidateQueries({ queryKey: ['admin-leaves'] });
    },
    onError: (err: any) => toast.error(err?.message ?? 'Failed to dismiss staff'),
  });

  const handleApprove = async (id: string, staffName: string) => {
    if (!(await confirm({ title: `Approve leave for ${staffName}?`, confirmLabel: 'Approve' })))
      return;
    approveMutation.mutate(id);
  };

  const handleReject = async (id: string, staffName: string) => {
    if (
      !(await confirm({
        title: `Reject leave for ${staffName}?`,
        confirmLabel: 'Reject',
        destructive: true,
      }))
    )
      return;
    rejectMutation.mutate(id);
  };

  const handleDismiss = async (staffId: string, staffName: string) => {
    if (
      !(await confirm({
        title: `Mark ${staffName} as having left the society?`,
        body: 'Today becomes their leaving date, and their account is suspended.',
        confirmLabel: 'Mark as left',
        destructive: true,
      }))
    )
      return;
    dismissMutation.mutate(staffId);
  };

  // Only an actual resignation/termination offers "Mark as left" — an
  // emergency leave is a leave.
  const isResignationType = (leaveType: string) =>
    ['RESIGNATION', 'TERMINATION'].includes(leaveType?.toUpperCase());

  const filtered = (leaves ?? []).filter((l) => tab === 'ALL' || l.status === tab);

  const countFor = (key: TabFilter) => {
    if (!leaves) return 0;
    if (key === 'ALL') return leaves.length;
    return leaves.filter((l) => l.status === key).length;
  };

  return (
    <div className="p-6 lg:p-8">
      {confirmDialog}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Staff Leave Requests</h1>
        <p className="mt-1 text-sm text-gray-500">{leaves?.length ?? 0} total</p>
      </div>

      {/* Filter tabs */}
      <div className="mb-6 flex flex-wrap gap-2">
        {TABS.map(({ key, label }) => {
          const count = countFor(key);
          return (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={cn(
                'flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
                tab === key
                  ? 'border-primary-500 bg-primary-500 text-white'
                  : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300',
              )}
            >
              {label}
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-xs font-semibold',
                  tab === key ? 'bg-white text-primary-600' : 'bg-gray-100 text-gray-600',
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-2xl bg-gray-100" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          onRetry={refetch}
          message="Leave requests couldn't be loaded. Please try again."
        />
      ) : !filtered.length ? (
        <div className="rounded-2xl border border-gray-100 bg-white py-16 text-center shadow-sm">
          <CalendarDays className="mx-auto mb-3 h-10 w-10 text-gray-300" />
          <p className="text-sm text-gray-500">No leave requests yet</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-50">
                  {[
                    'Staff Name',
                    'Role',
                    'Leave Type',
                    'From Date',
                    'To Date',
                    'Reason',
                    'Status',
                    'Actions',
                  ].map((h) => (
                    <th
                      key={h}
                      className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((leave) => {
                  const meta = STATUS_META[leave.status];
                  const isPending = leave.status === 'PENDING';
                  const isMutating =
                    approveMutation.isPending ||
                    rejectMutation.isPending ||
                    dismissMutation.isPending;
                  return (
                    <tr
                      key={leave.id}
                      className="border-b border-gray-50 last:border-0 hover:bg-gray-50/50"
                    >
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-100">
                            <span className="text-xs font-semibold text-primary-600">
                              {leave.staff.name
                                .split(' ')
                                .map((n) => n[0])
                                .join('')
                                .slice(0, 2)
                                .toUpperCase()}
                            </span>
                          </div>
                          <span className="font-medium text-gray-900">{leave.staff.name}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-xs capitalize text-gray-500">
                        {leave.staff.role ?? '—'}
                      </td>
                      <td className="px-5 py-3 capitalize text-gray-700">
                        {leave.leaveType?.toLowerCase().replace('_', ' ') ?? '—'}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-xs text-gray-600">
                        {formatDate(leave.fromDate)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-xs text-gray-600">
                        {formatDate(leave.toDate)}
                      </td>
                      <td className="max-w-xs px-5 py-3 text-gray-600">
                        <p className="truncate" title={leave.reason}>
                          {leave.reason || '—'}
                        </p>
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={cn('rounded-full px-2.5 py-1 text-xs font-medium', meta.color)}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex flex-col gap-1.5">
                          {isPending && (
                            <div className="flex gap-2">
                              <button
                                onClick={() => handleApprove(leave.id, leave.staff.name)}
                                disabled={isMutating}
                                className="whitespace-nowrap rounded-lg bg-green-500 px-3 py-1.5 text-xs text-white transition-colors hover:bg-green-600 disabled:opacity-50"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => handleReject(leave.id, leave.staff.name)}
                                disabled={isMutating}
                                className="whitespace-nowrap rounded-lg bg-red-500 px-3 py-1.5 text-xs text-white transition-colors hover:bg-red-600 disabled:opacity-50"
                              >
                                Reject
                              </button>
                            </div>
                          )}
                          {isResignationType(leave.leaveType) &&
                            (leave.staff.id || leave.staffId) && (
                              <button
                                onClick={() =>
                                  handleDismiss(
                                    (leave.staff.id || leave.staffId)!,
                                    leave.staff.name,
                                  )
                                }
                                disabled={dismissMutation.isPending}
                                className="whitespace-nowrap rounded-lg bg-orange-500 px-3 py-1.5 text-xs text-white transition-colors hover:bg-orange-600 disabled:opacity-50"
                              >
                                Mark as Left Society
                              </button>
                            )}
                          {!isPending && leave.adminNote && (
                            <p
                              className="max-w-[120px] truncate text-xs text-gray-400"
                              title={leave.adminNote}
                            >
                              {leave.adminNote}
                            </p>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
