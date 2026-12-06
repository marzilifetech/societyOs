'use client';

import { useQuery } from '@tanstack/react-query';

import { api } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

interface FinancialSnapshotData {
  collected: number;
  outstanding: number;
  overdue: number;
  period: string;
}

/**
 * Collected, outstanding and overdue maintenance for the period.
 *
 * Moved out of the dashboard page as it was, markup unchanged: payments
 * screens, UI included, change only with the owner's approval (AGENTS.md,
 * "Stop and ask"). Its design-system pass waits for that.
 */
export function FinancialSnapshot() {
  const societyId = useAuthStore(
    (s: { user: { societyId: string } | null }) => s.user?.societyId ?? 'default',
  );
  const { data: financial } = useQuery({
    queryKey: ['financial', societyId],
    queryFn: () => api.get<FinancialSnapshotData>('/admin/dashboard/financial'),
  });

  return (
    <div className="mb-8 grid grid-cols-3 gap-4">
      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <p className="mb-1 text-sm text-gray-500">Collected</p>
        {financial ? (
          <p className="text-2xl font-bold text-green-600">
            ₹{financial.collected.toLocaleString()}
          </p>
        ) : (
          <div className="h-8 w-24 animate-pulse rounded bg-gray-200" />
        )}
        {financial && <p className="mt-1 text-xs text-gray-400">{financial.period}</p>}
      </div>
      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <p className="mb-1 text-sm text-gray-500">Outstanding</p>
        {financial ? (
          <p className="text-2xl font-bold text-amber-500">
            ₹{financial.outstanding.toLocaleString()}
          </p>
        ) : (
          <div className="h-8 w-24 animate-pulse rounded bg-gray-200" />
        )}
        {financial && <p className="mt-1 text-xs text-gray-400">{financial.period}</p>}
      </div>
      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <p className="mb-1 text-sm text-gray-500">Overdue</p>
        {financial ? (
          <p className="text-2xl font-bold text-red-500">₹{financial.overdue.toLocaleString()}</p>
        ) : (
          <div className="h-8 w-24 animate-pulse rounded bg-gray-200" />
        )}
        {financial && <p className="mt-1 text-xs text-gray-400">{financial.period}</p>}
      </div>
    </div>
  );
}
