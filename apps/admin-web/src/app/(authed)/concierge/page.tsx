'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ConciergeBell } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { flatLabel, humanizeEnum } from '@/lib/display';

type ConciergeRequest = {
  id: string;
  type: string;
  description?: string;
  status: string;
  note?: string;
  createdAt: string;
  resident?: {
    user?: { name?: string | null } | null;
    flat?: { block: string; number: string } | null;
  } | null;
};

const STATUSES = ['ALL', 'PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const;

const STATUS_META: Record<string, { label: string; color: string }> = {
  PENDING: { label: 'Pending', color: 'bg-amber-100 text-amber-700' },
  // Both were missing, so an assigned or accepted request showed as "Pending".
  ASSIGNED: { label: 'Assigned', color: 'bg-purple-100 text-purple-700' },
  ACCEPTED: { label: 'Accepted', color: 'bg-purple-100 text-purple-700' },
  IN_PROGRESS: { label: 'In Progress', color: 'bg-blue-100 text-blue-700' },
  COMPLETED: { label: 'Completed', color: 'bg-green-100 text-green-700' },
  CANCELLED: { label: 'Cancelled', color: 'bg-gray-100 text-gray-600' },
};

export default function ConciergeRequestsPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('ALL');
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState('');

  const { data: allRequests } = useQuery({
    queryKey: ['admin-concierge', 'ALL'],
    queryFn: () => api.get<ConciergeRequest[]>('/concierge/admin/requests'),
  });

  const {
    data: requests,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['admin-concierge', status],
    queryFn: () =>
      api.get<ConciergeRequest[]>(
        `/concierge/admin/requests${status !== 'ALL' ? `?status=${status}` : ''}`,
      ),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, newStatus, note }: { id: string; newStatus: string; note?: string }) =>
      api.patch(`/concierge/admin/requests/${id}/status`, {
        status: newStatus,
        ...(note ? { note } : {}),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-concierge'] });
      toast.success('Status updated');
      setCompletingId(null);
      setNoteInput('');
    },
    onError: (err: Error) => {
      toast.error(err.message ?? 'Failed to update status');
    },
  });

  const countFor = (s: (typeof STATUSES)[number]) => {
    if (!allRequests) return null;
    if (s === 'ALL') return allRequests.length;
    return allRequests.filter((r) => r.status === s).length;
  };

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Concierge Requests</h1>
        <p className="mt-1 text-sm text-gray-500">Manage resident concierge service requests</p>
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        {STATUSES.map((s) => {
          const count = countFor(s);
          return (
            <button
              key={s}
              onClick={() => setStatus(s)}
              className={cn(
                'flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
                status === s
                  ? 'border-primary-500 bg-primary-500 text-white'
                  : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300',
              )}
            >
              {s === 'ALL' ? 'All' : (STATUS_META[s]?.label ?? s)}
              {count !== null && (
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-xs font-semibold',
                    status === s ? 'bg-white text-primary-600' : 'bg-gray-100 text-gray-600',
                  )}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="overflow-hidden overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm">
        {isLoading ? (
          <div className="py-16 text-center text-gray-400">Loading…</div>
        ) : isError ? (
          <ErrorState
            onRetry={refetch}
            message="Concierge requests couldn't be loaded. Your data is safe — please try again."
          />
        ) : !requests?.length ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <ConciergeBell className="mb-3 h-10 w-10 text-gray-300" />
            <p className="font-medium text-gray-700">No concierge requests yet</p>
            <p className="mt-1 text-sm text-gray-400">
              Resident concierge requests will appear here.
            </p>
          </div>
        ) : (
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                {['Resident', 'Flat', 'Type', 'Description', 'Status', 'Date', 'Actions'].map(
                  (h) => (
                    <th
                      key={h}
                      className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500"
                    >
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {requests.map((req) => {
                const meta = STATUS_META[req.status] ?? {
                  label: humanizeEnum(req.status),
                  color: 'bg-gray-100 text-gray-600',
                };
                return (
                  <tr key={req.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-sm text-gray-700">
                      {req.resident?.user?.name ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500">
                      {flatLabel(req.resident?.flat)}
                    </td>
                    <td className="px-4 py-3 text-sm font-medium text-gray-900">
                      {humanizeEnum(req.type)}
                    </td>
                    <td className="max-w-[200px] truncate px-4 py-3 text-sm text-gray-400">
                      {req.description ?? '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn('rounded-full px-2.5 py-1 text-xs font-medium', meta.color)}
                      >
                        {meta.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-400">
                      {new Date(req.createdAt).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                      })}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1.5">
                        <div className="flex gap-1.5">
                          {req.status === 'PENDING' && (
                            <button
                              className="rounded-lg bg-primary-50 px-2.5 py-1 text-xs text-primary-600 transition-colors hover:bg-primary-100"
                              onClick={() =>
                                updateMutation.mutate({ id: req.id, newStatus: 'IN_PROGRESS' })
                              }
                              disabled={updateMutation.isPending}
                            >
                              Start
                            </button>
                          )}
                          {req.status === 'IN_PROGRESS' && completingId !== req.id && (
                            <button
                              className="rounded-lg bg-green-50 px-2.5 py-1 text-xs text-green-700 transition-colors hover:bg-green-100"
                              onClick={() => {
                                setCompletingId(req.id);
                                setNoteInput('');
                              }}
                            >
                              Complete
                            </button>
                          )}
                        </div>
                        {completingId === req.id && (
                          <div className="flex flex-col gap-1.5">
                            <input
                              type="text"
                              value={noteInput}
                              onChange={(e) => setNoteInput(e.target.value)}
                              placeholder="Add a note (optional)…"
                              className="w-48 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs outline-none focus:border-primary-400"
                            />
                            <div className="flex gap-1.5">
                              <button
                                className="rounded-lg bg-primary-500 px-2.5 py-1 text-xs text-white transition-colors hover:bg-primary-600"
                                onClick={() =>
                                  updateMutation.mutate({
                                    id: req.id,
                                    newStatus: 'COMPLETED',
                                    note: noteInput || undefined,
                                  })
                                }
                                disabled={updateMutation.isPending}
                              >
                                Confirm
                              </button>
                              <button
                                className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs text-gray-700 transition-colors hover:bg-gray-200"
                                onClick={() => setCompletingId(null)}
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
