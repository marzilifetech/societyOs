'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plane } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { useConfirm } from '@marzi/ui-web';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';

type TravelPauseStatus = 'PENDING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';

const STATUS_META: Record<TravelPauseStatus, { label: string; color: string }> = {
  PENDING: { label: 'Pending', color: 'bg-amber-100 text-amber-700' },
  ACTIVE: { label: 'Active', color: 'bg-green-100 text-green-700' },
  COMPLETED: { label: 'Completed', color: 'bg-blue-100 text-blue-700' },
  CANCELLED: { label: 'Cancelled', color: 'bg-gray-100 text-gray-600' },
};

const FILTER_OPTIONS = ['ALL', 'PENDING', 'ACTIVE', 'COMPLETED', 'CANCELLED'] as const;
type FilterOption = (typeof FILTER_OPTIONS)[number];

type TravelPause = {
  id: string;
  startDate: string;
  returnDate: string;
  actualReturnDate?: string;
  servicesPaused: string[];
  reason?: string;
  status: TravelPauseStatus;
  createdAt: string;
  resident?: {
    user?: { name: string; email: string };
    flat?: { number: string; block: string };
  };
};

function PauseCard({
  pause,
  onApprove,
  onReject,
  loading,
}: {
  pause: TravelPause;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  loading: boolean;
}) {
  const meta = STATUS_META[pause.status] ?? STATUS_META.PENDING;
  const { resident } = pause;
  const name = resident?.user?.name ?? 'Resident';
  const flat = resident?.flat ? `${resident.flat.block}-${resident.flat.number}` : '—';

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex items-start justify-between gap-4">
        <div>
          <p className="font-semibold text-gray-900">{name}</p>
          <p className="mt-0.5 text-xs text-gray-500">Flat {flat}</p>
        </div>
        <span className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', meta.color)}>
          {meta.label}
        </span>
      </div>

      <div className="mb-3 flex gap-4 text-sm text-gray-700">
        <div>
          <p className="mb-0.5 text-xs uppercase tracking-wide text-gray-400">Departure</p>
          <p className="font-medium">
            {new Date(pause.startDate).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </p>
        </div>
        <div>
          <p className="mb-0.5 text-xs uppercase tracking-wide text-gray-400">Return</p>
          <p className="font-medium">
            {new Date(pause.returnDate).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </p>
        </div>
        {pause.actualReturnDate && (
          <div>
            <p className="mb-0.5 text-xs uppercase tracking-wide text-gray-400">Actual Return</p>
            <p className="font-medium text-green-600">
              {new Date(pause.actualReturnDate).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
              })}
            </p>
          </div>
        )}
      </div>

      {pause.servicesPaused.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {pause.servicesPaused.map((s) => (
            <span key={s} className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
              {s}
            </span>
          ))}
        </div>
      )}

      {pause.reason && <p className="mb-3 text-sm italic text-gray-600">{pause.reason}</p>}

      {pause.status === 'PENDING' && (
        <div className="mt-2 flex gap-2">
          <button
            onClick={() => onApprove(pause.id)}
            disabled={loading}
            className="flex-1 rounded-xl bg-green-500 py-2 text-sm font-semibold text-white transition hover:bg-green-600 disabled:opacity-50"
          >
            Approve
          </button>
          <button
            onClick={() => onReject(pause.id)}
            disabled={loading}
            className="flex-1 rounded-xl border border-red-300 bg-white py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
          >
            Reject
          </button>
        </div>
      )}
    </div>
  );
}

export default function TravelPage() {
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<FilterOption>('ALL');

  const {
    data: pauses = [],
    isLoading,
    isError,
    refetch,
  } = useQuery<TravelPause[]>({
    queryKey: ['admin-travel-pauses', filter],
    queryFn: () =>
      api.get<TravelPause[]>(
        filter === 'ALL' ? '/admin/travel-pauses' : `/admin/travel-pauses?status=${filter}`,
      ),
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/admin/travel-pauses/${id}/approve`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-travel-pauses'] });
      toast.success('Travel pause approved');
    },
    onError: (err: Error) => toast.error(err.message ?? 'Failed to approve'),
  });

  const rejectMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/admin/travel-pauses/${id}/reject`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-travel-pauses'] });
      toast.success('Travel pause rejected');
    },
    onError: (err: Error) => toast.error(err.message ?? 'Failed to reject'),
  });

  const pendingCount = pauses.filter((p) => p.status === 'PENDING').length;
  const activeCount = pauses.filter((p) => p.status === 'ACTIVE').length;
  const loading = approveMutation.isPending || rejectMutation.isPending;

  return (
    <div className="mx-auto max-w-4xl p-6 lg:p-8">
      {confirmDialog}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Travel Pauses</h1>
        <p className="mt-1 text-sm text-gray-500">Manage resident travel pause requests</p>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { label: 'Pending', value: pendingCount, color: 'text-amber-600' },
          { label: 'Active', value: activeCount, color: 'text-green-600' },
          { label: 'Total', value: pauses.length, color: 'text-gray-900' },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm"
          >
            <p className="text-xs uppercase tracking-wide text-gray-500">{stat.label}</p>
            <p className={cn('mt-1 text-2xl font-bold', stat.color)}>{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        {FILTER_OPTIONS.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={cn(
              'rounded-full border px-3 py-1.5 text-sm font-medium transition',
              filter === f
                ? 'border-primary-500 bg-primary-500 text-white'
                : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300',
            )}
          >
            {f === 'ALL' ? 'All' : (STATUS_META[f as TravelPauseStatus]?.label ?? f)}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="flex h-48 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary-500 border-t-transparent" />
        </div>
      ) : isError ? (
        <ErrorState
          onRetry={refetch}
          message="Travel pauses couldn't be loaded. Please try again."
        />
      ) : pauses.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-gray-200 bg-white py-16 text-center shadow-sm">
          <Plane className="mb-3 h-10 w-10 text-gray-300" />
          <p className="font-medium text-gray-700">No travel pauses yet</p>
          <p className="mt-1 text-sm text-gray-400">
            Resident travel pause requests will appear here.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {pauses.map((pause) => (
            <PauseCard
              key={pause.id}
              pause={pause}
              onApprove={(id) => approveMutation.mutate(id)}
              onReject={async (id) => {
                if (
                  await confirm({
                    title: 'Reject this travel pause?',
                    confirmLabel: 'Reject',
                    destructive: true,
                  })
                )
                  rejectMutation.mutate(id);
              }}
              loading={loading}
            />
          ))}
        </div>
      )}
    </div>
  );
}
