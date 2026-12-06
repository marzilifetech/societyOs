'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Shirt } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import {
  flatLabel,
  humanizeEnum,
  laundryNextStep,
  laundryStatus,
  onIstDay,
  personName,
} from '@/lib/display';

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

export default function LaundryBookingsPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('ALL');
  const [dateFilter, setDateFilter] = useState('');

  const buildQuery = (s: (typeof STATUSES)[number]) => {
    const params = new URLSearchParams();
    if (s !== 'ALL') params.set('status', s);
    const qs = params.toString();
    return `/laundry/admin/laundry/bookings${qs ? `?${qs}` : ''}`;
  };

  const { data: allBookings } = useQuery({
    queryKey: ['admin-laundry', 'ALL', ''],
    queryFn: () => api.get<LaundryBooking[]>('/laundry/admin/laundry/bookings'),
  });

  const {
    data: statusBookings,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['admin-laundry', status],
    queryFn: () => api.get<LaundryBooking[]>(buildQuery(status)),
  });
  // The picked day, in India time. The API has no date filter (it ignored
  // ?date=), so the picker filtered nothing; the page holds every booking.
  const bookings = dateFilter
    ? statusBookings?.filter((b) => onIstDay(b.date, dateFilter))
    : statusBookings;

  const updateMutation = useMutation({
    mutationFn: ({ id, newStatus }: { id: string; newStatus: string }) =>
      api.patch(`/laundry/admin/laundry/bookings/${id}/status`, { status: newStatus }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-laundry'] });
      toast.success('Status updated');
    },
    onError: (err: Error) => {
      toast.error(err.message ?? 'Failed to update status');
    },
  });

  const countFor = (s: (typeof STATUSES)[number]) => {
    if (!allBookings) return null;
    if (s === 'ALL') return allBookings.length;
    return allBookings.filter((b) => b.status === s).length;
  };

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Laundry Bookings</h1>
        <p className="mt-1 text-sm text-gray-500">Manage laundry slot bookings</p>
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-4">
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="rounded-xl border border-gray-200 px-3 py-1.5 text-sm outline-none focus:border-primary-400"
        />
        {dateFilter && (
          <button
            className="text-xs text-gray-400 transition-colors hover:text-gray-600"
            onClick={() => setDateFilter('')}
          >
            Clear date
          </button>
        )}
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
              {s === 'ALL' ? 'All' : laundryStatus(s).label}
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

      <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm">
        {isLoading ? (
          <div className="py-16 text-center text-gray-400">Loading…</div>
        ) : isError ? (
          <ErrorState
            onRetry={refetch}
            message="Laundry bookings couldn't be loaded. Your data is safe — please try again."
          />
        ) : !bookings?.length ? (
          <div className="py-16 text-center">
            <Shirt className="mx-auto mb-3 h-10 w-10 text-gray-300" />
            <p className="font-medium text-gray-700">No laundry bookings</p>
            <p className="mt-1 text-sm text-gray-400">
              Resident bookings will appear here as they&apos;re scheduled.
            </p>
          </div>
        ) : (
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                {['Resident', 'Flat', 'Date', 'Time Slot', 'Type', 'Status', 'Actions'].map((h) => (
                  <th
                    key={h}
                    className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {bookings.map((booking) => {
                const meta = laundryStatus(booking.status);
                const next = laundryNextStep(booking.status);
                return (
                  <tr key={booking.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-sm text-gray-700">
                      {personName(booking.resident)}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500">
                      {flatLabel(booking.resident?.flat)}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">
                      {new Date(booking.date).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">{booking.timeSlot}</td>
                    <td className="px-4 py-3 text-sm font-medium text-gray-900">
                      {humanizeEnum(booking.type)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn('rounded-full px-2.5 py-1 text-xs font-medium', meta.color)}
                      >
                        {meta.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1.5">
                        {next && (
                          <button
                            className="rounded-lg bg-primary-50 px-2.5 py-1 text-xs text-primary-600 transition-colors hover:bg-primary-100"
                            onClick={() =>
                              updateMutation.mutate({ id: booking.id, newStatus: next.status })
                            }
                            disabled={updateMutation.isPending}
                          >
                            {next.label}
                          </button>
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
