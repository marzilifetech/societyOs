'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { useEffect, useState, useId } from 'react';
import { toast } from 'sonner';

import { useConfirm } from '@marzi/ui-web';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { dayLabel, humanizeEnum } from '@/lib/display';

type HousekeepingBooking = {
  id: string;
  type: string;
  scheduledAt: string | null;
  status: string;
  staffId?: string;
  staffName?: string;
  resident?: { name: string; unit?: { flatNumber: string } };
};

type HKStatus = 'ALL' | 'PENDING' | 'CONFIRMED' | 'IN_PROGRESS' | 'COMPLETED';

const STATUSES: HKStatus[] = ['ALL', 'PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED'];

const STATUS_META: Record<string, { label: string; color: string }> = {
  PENDING: { label: 'Pending', color: 'bg-amber-100 text-amber-700' },
  CONFIRMED: { label: 'Confirmed', color: 'bg-blue-100 text-blue-700' },
  IN_PROGRESS: { label: 'In Progress', color: 'bg-purple-100 text-purple-700' },
  COMPLETED: { label: 'Completed', color: 'bg-green-100 text-green-700' },
  CANCELLED: { label: 'Cancelled', color: 'bg-gray-100 text-gray-600' },
};

function AssignModal({ booking, onClose }: { booking: HousekeepingBooking; onClose: () => void }) {
  // Ties each label to its field, so a screen reader names it.
  const fieldId = useId();
  const qc = useQueryClient();
  const [staffId, setStaffId] = useState(booking.staffId ?? '');
  // Assignment is by staff member, picked from the society's active staff —
  // the old free-text "name or ID" box was rejected by the API every time.
  const { data: staffList = [], isLoading: staffLoading } = useQuery({
    queryKey: ['admin-staff'],
    queryFn: () =>
      api.get<{ id: string; name: string | null; designation?: string; isActive?: boolean }[]>(
        '/admin/staff',
      ),
  });
  const activeStaff = staffList.filter((s) => s.isActive !== false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const mutation = useMutation({
    mutationFn: ({ status, staffId }: { status: string; staffId?: string }) =>
      api.patch(`/housekeeping/${booking.id}/status`, { status, ...(staffId ? { staffId } : {}) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['housekeeping'] });
      toast.success('Staff assigned');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    mutation.mutate({ status: 'CONFIRMED', staffId: staffId || undefined });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="mb-1 text-base font-semibold text-gray-900">Assign Staff</h2>
        <p className="mb-4 text-xs text-gray-500">
          {booking.resident?.name} · {booking.resident?.unit?.flatNumber} ·{' '}
          {humanizeEnum(booking.type)}
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor={`${fieldId}-assign-to`}
              className="mb-1 block text-xs font-medium text-gray-700"
            >
              Assign to
            </label>
            <select
              id={`${fieldId}-assign-to`}
              value={staffId}
              onChange={(e) => setStaffId(e.target.value)}
              disabled={staffLoading}
              className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-primary-400"
              autoFocus
            >
              <option value="">
                {staffLoading ? 'Loading staff…' : 'Confirm without assigning'}
              </option>
              {activeStaff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name ?? 'Unnamed'}
                  {s.designation ? ` · ${s.designation}` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={mutation.isPending}
              className="flex-1 rounded-xl bg-primary-500 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-600 disabled:opacity-60"
            >
              {mutation.isPending ? 'Assigning…' : 'Confirm & Assign'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-gray-200 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function HousekeepingPage() {
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<HKStatus>('ALL');
  const [page, setPage] = useState(1);
  const [assignTarget, setAssignTarget] = useState<HousekeepingBooking | null>(null);

  const buildQuery = (s: HKStatus, p: number) => {
    const params = new URLSearchParams();
    // The society's bookings, not the admin's own household's (an admin who
    // also lives here would otherwise get only their own).
    params.set('scope', 'all');
    if (s !== 'ALL') params.set('status', s);
    params.set('page', String(p));
    return `/housekeeping?${params.toString()}`;
  };

  const { data: allBookings } = useQuery({
    queryKey: ['housekeeping', 'ALL', 1],
    queryFn: () => api.get<HousekeepingBooking[]>('/housekeeping?scope=all'),
  });

  const {
    data: bookings,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['housekeeping', statusFilter, page],
    queryFn: () => api.get<HousekeepingBooking[]>(buildQuery(statusFilter, page)),
  });

  const completeMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/housekeeping/${id}/status`, { status: 'COMPLETED' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['housekeeping'] });
      toast.success('Marked as completed');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const countFor = (s: HKStatus) => {
    if (!allBookings) return null;
    if (s === 'ALL') return allBookings.length;
    return allBookings.filter((b) => b.status === s).length;
  };

  const statsKeys: Exclude<HKStatus, 'ALL'>[] = [
    'PENDING',
    'CONFIRMED',
    'IN_PROGRESS',
    'COMPLETED',
  ];

  return (
    <div className="p-6 lg:p-8">
      {confirmDialog}
      {assignTarget && <AssignModal booking={assignTarget} onClose={() => setAssignTarget(null)} />}

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Housekeeping</h1>
        <p className="mt-1 text-sm text-gray-500">
          Manage housekeeping schedules and staff assignments
        </p>
      </div>

      {/* Stats row */}
      {allBookings && (
        <div className="mb-6 grid grid-cols-4 gap-3">
          {statsKeys.map((s) => {
            const meta = STATUS_META[s];
            const count = countFor(s) ?? 0;
            return (
              <div key={s} className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                <p className="mb-1 text-xs font-medium text-gray-500">{meta.label}</p>
                <p className="text-2xl font-bold text-gray-900">{count}</p>
              </div>
            );
          })}
        </div>
      )}

      {/* Filter tabs */}
      <div className="mb-6 flex flex-wrap gap-2">
        {STATUSES.map((s) => {
          const count = countFor(s);
          return (
            <button
              key={s}
              onClick={() => {
                setStatusFilter(s);
                setPage(1);
              }}
              className={cn(
                'flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
                statusFilter === s
                  ? 'border-primary-500 bg-primary-500 text-white'
                  : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300',
              )}
            >
              {s === 'ALL' ? 'All' : (STATUS_META[s]?.label ?? s)}
              {count !== null && (
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-xs font-semibold',
                    statusFilter === s ? 'bg-white text-primary-600' : 'bg-gray-100 text-gray-600',
                  )}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-2xl bg-gray-100" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState onRetry={refetch} message="Bookings couldn't be loaded. Please try again." />
      ) : !bookings?.length ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-gray-100 bg-white py-16 text-center shadow-sm">
          <Sparkles className="mb-3 h-10 w-10 text-gray-300" />
          <p className="font-medium text-gray-700">No housekeeping bookings</p>
          <p className="mt-1 text-sm text-gray-400">
            Resident bookings will appear here as they come in.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-50">
                <th className="px-5 py-3 text-left text-xs font-medium text-gray-500">Resident</th>
                <th className="px-5 py-3 text-left text-xs font-medium text-gray-500">Type</th>
                <th className="px-5 py-3 text-left text-xs font-medium text-gray-500">Scheduled</th>
                <th className="px-5 py-3 text-left text-xs font-medium text-gray-500">Status</th>
                <th className="px-5 py-3 text-left text-xs font-medium text-gray-500">
                  Assigned Staff
                </th>
                <th className="px-5 py-3 text-right text-xs font-medium text-gray-500">Actions</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((b) => {
                const meta = STATUS_META[b.status] ?? {
                  label: b.status,
                  color: 'bg-gray-100 text-gray-600',
                };
                return (
                  <tr
                    key={b.id}
                    className="border-b border-gray-50 last:border-0 hover:bg-gray-50/50"
                  >
                    <td className="px-5 py-3">
                      <p className="font-medium text-gray-900">{b.resident?.name ?? '—'}</p>
                      <p className="text-xs text-gray-400">{b.resident?.unit?.flatNumber ?? ''}</p>
                    </td>
                    <td className="px-5 py-3 text-gray-600">{humanizeEnum(b.type)}</td>
                    <td className="px-5 py-3 text-xs text-gray-600">{dayLabel(b.scheduledAt)}</td>
                    <td className="px-5 py-3">
                      <span
                        className={cn('rounded-full px-2.5 py-1 text-xs font-medium', meta.color)}
                      >
                        {meta.label}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-xs text-gray-500">{b.staffName ?? '—'}</td>
                    <td className="px-5 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {b.status !== 'COMPLETED' && b.status !== 'CANCELLED' && (
                          <button
                            onClick={() => setAssignTarget(b)}
                            className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs text-blue-700 transition-colors hover:bg-blue-100"
                          >
                            Assign Staff
                          </button>
                        )}
                        {(b.status === 'CONFIRMED' || b.status === 'IN_PROGRESS') && (
                          <button
                            onClick={async () => {
                              if (
                                await confirm({
                                  title: 'Mark this booking as completed?',
                                  confirmLabel: 'Mark complete',
                                })
                              )
                                completeMutation.mutate(b.id);
                            }}
                            disabled={completeMutation.isPending}
                            className="rounded-lg bg-green-50 px-3 py-1.5 text-xs text-green-700 transition-colors hover:bg-green-100 disabled:opacity-60"
                          >
                            {completeMutation.isPending ? 'Saving…' : 'Mark Complete'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t border-gray-50 px-5 py-3">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-gray-600 hover:text-gray-900 disabled:opacity-40"
            >
              Previous
            </button>
            <span className="text-xs text-gray-500">Page {page}</span>
            <button
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-gray-600 hover:text-gray-900"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
