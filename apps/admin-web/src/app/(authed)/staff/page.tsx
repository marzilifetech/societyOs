'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, HardHat, CalendarDays, DollarSign, Upload } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Fragment, useState } from 'react';
import { toast } from 'sonner';

import { useConfirm } from '@marzi/ui-web';

import type { StaffUser, LeaveRequest, LeaveStatus } from '@societyos/api-client';

import { ErrorState } from '@/components/ui/ErrorState';
import { api, downloadAdminFile } from '@/lib/api';
import { cn } from '@/lib/cn';
import { humanizeEnum, leaveDays, plural } from '@/lib/display';
import { PERMISSIONS } from '@/lib/permissions';
import { Can } from '@/lib/useAccess';

type StaffLoan = {
  id: string;
  amount: string | number;
  reason?: string | null;
  status: string;
  createdAt: string;
};

const LOAN_STATUS_COLORS: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-700',
  APPROVED: 'bg-green-100 text-green-700',
  REJECTED: 'bg-red-100 text-red-700',
  REPAID: 'bg-gray-100 text-gray-600',
};

function StaffLoansSection({ staffId }: { staffId: string }) {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ amount: '', reason: '' });

  const { data: loans, isLoading } = useQuery({
    queryKey: ['admin-staff-loans', staffId],
    queryFn: () => api.get<StaffLoan[]>(`/admin/staff/${staffId}/loans`),
  });

  const createMutation = useMutation({
    mutationFn: (data: { amount: number; reason?: string }) =>
      api.post(`/admin/staff/${staffId}/loans`, data),
    onSuccess: () => {
      toast.success('Loan recorded');
      qc.invalidateQueries({ queryKey: ['admin-staff-loans', staffId] });
      setShowForm(false);
      setForm({ amount: '', reason: '' });
    },
    onError: (err: any) => toast.error(err?.message ?? 'Failed to record loan'),
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const amt = parseFloat(form.amount);
    if (!amt || amt <= 0) {
      toast.error('Enter a valid amount');
      return;
    }
    createMutation.mutate({ amount: amt, reason: form.reason || undefined });
  }

  return (
    <div className="mt-4 border-t border-gray-100 pt-4">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <DollarSign className="h-3.5 w-3.5 text-gray-400" />
          <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Loans</span>
          {loans?.length ? (
            <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-700">
              {loans.length}
            </span>
          ) : null}
        </div>
        <Can permission={[PERMISSIONS.STAFF_WRITE, PERMISSIONS.BILLING_WRITE]}>
          <button
            onClick={() => setShowForm((v) => !v)}
            className="text-xs font-medium text-primary-600 hover:text-primary-700"
          >
            {showForm ? 'Cancel' : '+ Record Loan'}
          </button>
        </Can>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="mb-3 flex flex-wrap gap-2">
          <input
            type="number"
            min="1"
            step="0.01"
            placeholder="Amount (₹)"
            className="w-32 rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm outline-none focus:border-primary-400"
            value={form.amount}
            onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
          />
          <input
            type="text"
            placeholder="Reason (optional)"
            className="min-w-32 flex-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm outline-none focus:border-primary-400"
            value={form.reason}
            onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
          />
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="rounded-lg bg-primary-500 px-3 py-1.5 text-xs text-white hover:bg-primary-600 disabled:opacity-50"
          >
            Save
          </button>
        </form>
      )}

      {isLoading ? (
        <p className="text-xs text-gray-400">Loading loans…</p>
      ) : !loans?.length ? (
        <p className="text-xs text-gray-400">No loans recorded</p>
      ) : (
        <table className="w-full text-xs">
          <thead>
            <tr className="text-gray-400">
              <th className="pb-1 text-left font-medium">Date</th>
              <th className="pb-1 text-left font-medium">Amount</th>
              <th className="pb-1 text-left font-medium">Reason</th>
              <th className="pb-1 text-left font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {loans.map((loan) => (
              <tr key={loan.id}>
                <td className="py-1 pr-4 text-gray-500">
                  {new Date(loan.createdAt).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </td>
                <td className="py-1 pr-4 font-semibold text-gray-800">
                  ₹{Number(loan.amount).toLocaleString('en-IN')}
                </td>
                <td className="py-1 pr-4 text-gray-500">{loan.reason ?? '—'}</td>
                <td className="py-1">
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 font-medium',
                      LOAN_STATUS_COLORS[loan.status] ?? 'bg-gray-100 text-gray-600',
                    )}
                  >
                    {loan.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

const DEPT_COLORS: Record<string, string> = {
  SECURITY: 'bg-blue-100 text-blue-700',
  HOUSEKEEPING: 'bg-green-100 text-green-700',
  MAINTENANCE: 'bg-amber-100 text-amber-700',
  ADMIN: 'bg-purple-100 text-purple-700',
  MEDICAL: 'bg-red-100 text-red-700',
};

const LEAVE_META: Record<LeaveStatus, { label: string; color: string }> = {
  PENDING: { label: 'Pending', color: 'bg-amber-100 text-amber-700' },
  APPROVED: { label: 'Approved', color: 'bg-green-100 text-green-700' },
  REJECTED: { label: 'Rejected', color: 'bg-red-100 text-red-700' },
  CANCELLED: { label: 'Cancelled', color: 'bg-gray-100 text-gray-600' },
};

type LeaveFilterTab = 'All' | 'PENDING' | 'APPROVED' | 'REJECTED';

type LeaveWithStaff = LeaveRequest & { staff?: Pick<StaffUser, 'name' | 'role'> };

type StaffDetail = StaffUser & {
  designation?: string;
  department?: string | null;
  categories?: string[];
  joiningDate?: string;
  leavingDate?: string | null;
  salary?: number;
  /**
   * Account state, from User.status. The list omitted it entirely, so
   * "Deactivate" reported success while the row rendered identically —
   * the "shown as completed but it isn't processed" report.
   */
  status?: 'ACTIVE' | 'INACTIVE' | 'PENDING' | 'SUSPENDED' | 'REJECTED';
  isActive?: boolean;
};

function StaffDrawer({ staffId }: { staffId: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-staff', staffId],
    queryFn: () => api.get<StaffDetail>(`/admin/staff/${staffId}`),
  });

  if (isLoading) {
    return (
      <tr>
        <td colSpan={6} className="bg-gray-50 px-4 py-3 text-center text-sm text-gray-400">
          Loading…
        </td>
      </tr>
    );
  }

  return (
    <tr>
      <td colSpan={6} className="border-b border-gray-100 bg-gray-50 px-4 py-4">
        <div className="flex flex-wrap gap-6 text-sm">
          <div>
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500">
              Designation
            </p>
            <p className="text-gray-900">{data?.designation || '—'}</p>
          </div>
          <div>
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500">
              Categories
            </p>
            <div className="mt-0.5 flex flex-wrap gap-1">
              {data?.categories?.length ? (
                data.categories.map((cat) => (
                  <span
                    key={cat}
                    className={cn(
                      'rounded-full px-2 py-0.5 text-xs font-medium',
                      DEPT_COLORS[cat] ?? 'bg-gray-100 text-gray-600',
                    )}
                  >
                    {cat}
                  </span>
                ))
              ) : (
                <span className="text-gray-400">—</span>
              )}
            </div>
          </div>
          <div>
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500">
              Joining Date
            </p>
            <p className="text-gray-900">
              {data?.joiningDate
                ? new Date(data.joiningDate).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })
                : '—'}
            </p>
          </div>
          <div>
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500">
              Monthly Salary
            </p>
            <p className="text-gray-900">
              {data?.salary != null ? `₹${data.salary.toLocaleString('en-IN')}` : '—'}
            </p>
          </div>
        </div>
        {/* Loans are payroll data: roles without billing access got a 403 here. */}
        <Can permission={[PERMISSIONS.STAFF_READ, PERMISSIONS.BILLING_READ]}>
          <StaffLoansSection staffId={staffId} />
        </Can>
      </td>
    </tr>
  );
}

export default function StaffPage() {
  const [confirm, confirmDialog] = useConfirm();
  const router = useRouter();
  const qc = useQueryClient();
  const [leaveFilterTab, setLeaveFilterTab] = useState<LeaveFilterTab>('All');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [importCsv, setImportCsv] = useState('');
  const [importPreview, setImportPreview] = useState<any>(null);

  const {
    data: staff,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['admin-staff'],
    queryFn: () => api.get<StaffDetail[]>('/admin/staff'),
  });

  const { data: allLeaves } = useQuery({
    queryKey: ['admin-leaves-all'],
    queryFn: () => api.get<LeaveWithStaff[]>('/admin/leaves'),
  });

  const leaveActionMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) =>
      api.patch(`/admin/leaves/${id}/${action}`, {}),
    onSuccess: (_, { action }) => {
      qc.invalidateQueries({ queryKey: ['admin-leaves-pending'] });
      qc.invalidateQueries({ queryKey: ['admin-leaves-all'] });
      toast.success(action === 'approve' ? 'Leave approved.' : 'Leave rejected.');
    },
    onError: (err: Error & { code?: string }) => {
      if (err.code === 'LEAVE_ALREADY_DECIDED') {
        toast.error(`${err.message} Refresh the page if the list looks out of date.`);
        qc.invalidateQueries({ queryKey: ['admin-leaves-pending'] });
        qc.invalidateQueries({ queryKey: ['admin-leaves-all'] });
        return;
      }
      toast.error(err.code ? `${err.message} (${err.code})` : err.message);
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: (id: string) =>
      api.patch<{ alreadyInactive?: boolean }>(`/admin/staff/${id}/deactivate`, {}),
    onSuccess: (data) => {
      // Only claim success for something that actually changed. This toast used
      // to fire unconditionally while the row rendered identically, because the
      // list carried no account status at all.
      toast.success(
        data?.alreadyInactive
          ? 'This staff member was already deactivated.'
          : 'Staff member deactivated. They can no longer sign in.',
      );
      qc.invalidateQueries({ queryKey: ['admin-staff'] });
    },
    onError: (err: any) => toast.error(err?.message ?? 'Failed to deactivate staff'),
  });

  const reactivateMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/admin/staff/${id}/reactivate`, {}),
    onSuccess: () => {
      toast.success('Staff member reactivated. They can sign in again.');
      qc.invalidateQueries({ queryKey: ['admin-staff'] });
    },
    onError: (err: any) => toast.error(err?.message ?? 'Failed to reactivate staff'),
  });

  const previewStaffImport = useMutation({
    mutationFn: (csv: string) => api.post('/admin/staff/import/preview', { csv }),
    onSuccess: (data) => setImportPreview(data),
    onError: (err: Error) => toast.error(err.message),
  });

  const importStaffMutation = useMutation({
    mutationFn: (csv: string) => api.post('/admin/staff/import', { csv }),
    onSuccess: (data: any) => {
      qc.invalidateQueries({ queryKey: ['admin-staff'] });
      setShowImport(false);
      setImportCsv('');
      setImportPreview(null);
      toast.success(`Imported ${data.created} staff (${data.skipped} skipped)`);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const leaveCounts: Record<LeaveFilterTab, number> = {
    All: allLeaves?.length ?? 0,
    PENDING: allLeaves?.filter((l) => l.status === 'PENDING').length ?? 0,
    APPROVED: allLeaves?.filter((l) => l.status === 'APPROVED').length ?? 0,
    REJECTED: allLeaves?.filter((l) => l.status === 'REJECTED').length ?? 0,
  };

  const displayedLeaves =
    leaveFilterTab === 'All'
      ? (allLeaves ?? [])
      : (allLeaves?.filter((l) => l.status === leaveFilterTab) ?? []);

  const handleRowClick = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  const handleDeactivate = async (e: React.MouseEvent, id: string, name?: string) => {
    e.stopPropagation();
    if (
      !(await confirm({
        title: `Deactivate ${name ?? 'this staff member'}?`,
        body: 'They will not be able to sign in to the staff app until reactivated.',
        confirmLabel: 'Deactivate',
        destructive: true,
      }))
    )
      return;
    deactivateMutation.mutate(id);
  };

  const handleReactivate = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    reactivateMutation.mutate(id);
  };

  return (
    <div className="p-6 lg:p-8">
      {confirmDialog}
      <div className="mb-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Staff</h1>
            <p className="mt-1 text-sm text-gray-500">
              {plural(staff?.length ?? 0, 'staff member')}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setShowImport(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:border-gray-300"
            >
              <Upload className="h-4 w-4" /> Import CSV
            </button>
            <button
              type="button"
              onClick={() =>
                downloadAdminFile(
                  '/admin/staff/import/template',
                  'staff-import-template.csv',
                ).catch((e: Error) => toast.error(e.message))
              }
              className="rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-700"
            >
              Template
            </button>
            <button
              onClick={() => router.push('/staff/add')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-600"
            >
              <Plus className="h-4 w-4" /> Add Staff
            </button>
          </div>
        </div>
      </div>

      {/* Leave requests with filter tabs */}
      <div className="mb-6">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-700">
          Leave Requests
        </h2>
        {/* Filter tabs */}
        <div className="mb-3 flex flex-wrap gap-2">
          {(['All', 'PENDING', 'APPROVED', 'REJECTED'] as LeaveFilterTab[]).map((tab) => (
            <button
              key={tab}
              onClick={() => setLeaveFilterTab(tab)}
              className={cn(
                'flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                leaveFilterTab === tab
                  ? 'border-primary-500 bg-primary-500 text-white'
                  : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300',
              )}
            >
              {tab === 'All' ? 'All' : (LEAVE_META[tab as LeaveStatus]?.label ?? tab)}
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-xs',
                  leaveFilterTab === tab
                    ? 'bg-white text-primary-600'
                    : 'bg-gray-100 text-gray-600',
                )}
              >
                {leaveCounts[tab]}
              </span>
            </button>
          ))}
        </div>

        {displayedLeaves.length > 0 ? (
          <div className="space-y-3">
            {displayedLeaves.map((leave) => {
              const dayCount = leaveDays(leave.fromDate, leave.toDate);
              const isPending = leave.status === 'PENDING';
              return (
                <div
                  key={leave.id}
                  className={cn(
                    'flex items-center justify-between gap-4 rounded-2xl border bg-white p-4 shadow-sm',
                    isPending ? 'border-amber-200' : 'border-gray-100',
                  )}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-gray-900">
                        {leave.staff?.name ?? 'Unknown'} — {humanizeEnum(leave.leaveType)}
                      </p>
                      {leave.staff?.role && (
                        <span className="text-xs text-gray-500">
                          {humanizeEnum(leave.staff.role)}
                        </span>
                      )}
                      {dayCount != null && (
                        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
                          {plural(dayCount, 'day')}
                        </span>
                      )}
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-xs font-medium',
                          LEAVE_META[leave.status]?.color,
                        )}
                      >
                        {LEAVE_META[leave.status]?.label}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-gray-500">
                      {new Date(leave.fromDate).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                      })}{' '}
                      –{' '}
                      {new Date(leave.toDate).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-400">{leave.reason}</p>
                    {(leave as any).adminNote && (
                      <p className="mt-0.5 text-xs italic text-gray-400">
                        {(leave as any).adminNote}
                      </p>
                    )}
                  </div>
                  {isPending && (
                    <div className="flex shrink-0 gap-2">
                      <button
                        className="rounded-lg bg-green-500 px-3 py-1.5 text-xs text-white transition-colors hover:bg-green-600"
                        onClick={() =>
                          leaveActionMutation.mutate({ id: leave.id, action: 'approve' })
                        }
                      >
                        Approve
                      </button>
                      <button
                        className="rounded-lg bg-red-100 px-3 py-1.5 text-xs text-red-700 transition-colors hover:bg-red-200"
                        onClick={() =>
                          leaveActionMutation.mutate({ id: leave.id, action: 'reject' })
                        }
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-gray-100 bg-white py-8 text-center shadow-sm">
            <CalendarDays className="mx-auto mb-2 h-8 w-8 text-gray-300" />
            <p className="text-sm text-gray-500">No leave requests</p>
          </div>
        )}
      </div>

      {/* Staff table */}
      <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
        {isLoading ? (
          <div className="py-16 text-center text-gray-400">Loading…</div>
        ) : isError ? (
          <ErrorState
            onRetry={refetch}
            message="Staff couldn't be loaded. Your data is safe — please try again."
          />
        ) : !staff?.length ? (
          <div className="py-16 text-center">
            <HardHat className="mx-auto mb-3 h-10 w-10 text-gray-300" />
            <p className="text-sm text-gray-500">No staff yet</p>
            <button
              onClick={() => router.push('/staff/add')}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-primary-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-600"
            >
              <Plus className="h-4 w-4" /> Add Staff
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  {['Name', 'Phone', 'Role', 'Department', 'Joined', ''].map((h, i) => (
                    <th
                      key={i}
                      className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {staff.map((s) => (
                  <Fragment key={s.id}>
                    <tr
                      className={cn(
                        'cursor-pointer hover:bg-gray-50',
                        s.leavingDate || (s.status && s.status !== 'ACTIVE') ? 'opacity-60' : '',
                      )}
                      onClick={() => handleRowClick(s.id)}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div
                            className={cn(
                              'flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                              s.leavingDate ? 'bg-gray-100' : 'bg-primary-100',
                            )}
                          >
                            <span
                              className={cn(
                                'text-xs font-semibold',
                                s.leavingDate ? 'text-gray-400' : 'text-primary-600',
                              )}
                            >
                              {s.name
                                ?.split(' ')
                                .map((n) => n[0])
                                .join('')
                                .slice(0, 2)
                                .toUpperCase()}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-gray-900">{s.name}</span>
                            {s.leavingDate && (
                              <span className="rounded-full bg-gray-200 px-1.5 py-0.5 text-xs font-medium text-gray-500">
                                Ex-Staff
                              </span>
                            )}
                            {/* Deactivation blocks sign-in but leaves employment
                              intact, so it needs its own visible state — the
                              row previously looked untouched after the action
                              reported success. */}
                            {!s.leavingDate && s.status && s.status !== 'ACTIVE' && (
                              <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-700">
                                {s.status === 'INACTIVE'
                                  ? 'Inactive'
                                  : s.status === 'PENDING'
                                    ? 'Pending'
                                    : 'Suspended'}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">{s.phone}</td>
                      <td className="px-4 py-3 text-sm text-gray-600">{s.designation || s.role}</td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {s.department ? (
                          <span
                            className={cn(
                              'inline-block rounded-full px-2 py-0.5 text-xs',
                              DEPT_COLORS[s.department] ?? 'bg-gray-100 text-gray-600',
                            )}
                          >
                            {s.department}
                          </span>
                        ) : s.categories?.length ? (
                          <span
                            className={cn(
                              'inline-block rounded-full px-2 py-0.5 text-xs',
                              DEPT_COLORS[s.categories[0]] ?? 'bg-gray-100 text-gray-600',
                            )}
                          >
                            {s.categories.join(', ')}
                          </span>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-400">
                        {s.joiningDate
                          ? new Date(s.joiningDate).toLocaleDateString('en-IN', {
                              month: 'short',
                              year: 'numeric',
                            })
                          : '-'}
                      </td>
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        {s.status && s.status !== 'ACTIVE' ? (
                          <button
                            onClick={(e) => handleReactivate(e, s.id)}
                            disabled={reactivateMutation.isPending}
                            className="rounded-lg bg-green-100 px-3 py-1.5 text-xs text-green-700 transition-colors hover:bg-green-200 disabled:opacity-50"
                          >
                            Reactivate
                          </button>
                        ) : (
                          <button
                            onClick={(e) => handleDeactivate(e, s.id, s.name)}
                            disabled={deactivateMutation.isPending}
                            className="rounded-lg bg-red-100 px-3 py-1.5 text-xs text-red-700 transition-colors hover:bg-red-200 disabled:opacity-50"
                          >
                            Deactivate
                          </button>
                        )}
                      </td>
                    </tr>
                    {expandedId === s.id && <StaffDrawer staffId={s.id} />}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showImport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="mx-4 w-full max-w-md rounded-2xl bg-white p-6">
            <h2 className="mb-2 text-lg font-semibold">Import Staff CSV</h2>
            <p className="mb-3 text-xs text-gray-500">
              name, phone, designation, department, categories, salary
            </p>
            <input
              type="file"
              accept=".csv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  const csv = String(reader.result ?? '');
                  setImportCsv(csv);
                  previewStaffImport.mutate(csv);
                };
                reader.readAsText(file);
              }}
            />
            {importPreview && (
              <div className="mt-3 max-h-32 overflow-y-auto rounded-xl bg-gray-50 p-3 text-xs">
                <p>
                  {importPreview.valid?.length ?? 0} valid,{' '}
                  {plural(importPreview.errors?.length ?? 0, 'error')}
                </p>
                {importPreview.errors?.map((e: any) => (
                  <p key={e.row} className="text-red-600">
                    Row {e.row}: {e.reason}
                  </p>
                ))}
              </div>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => {
                  setShowImport(false);
                  setImportPreview(null);
                }}
                className="px-3 py-2 text-sm text-gray-500"
              >
                Cancel
              </button>
              <button
                disabled={!importCsv || importStaffMutation.isPending}
                onClick={() => importStaffMutation.mutate(importCsv)}
                className="rounded-xl bg-primary-500 px-4 py-2 text-sm text-white disabled:opacity-50"
              >
                Import
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
