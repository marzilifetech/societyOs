'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Car, X, Plus } from 'lucide-react';
import { useEffect, useState, useId } from 'react';
import { toast } from 'sonner';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { flatLabel, personName } from '@/lib/display';

type SlotType = 'CAR' | 'BIKE' | 'EV' | 'VISITOR' | 'HANDICAPPED';
type SlotStatus = 'AVAILABLE' | 'OCCUPIED';

interface ParkingSlot {
  id: string;
  slotNumber: string;
  type: SlotType;
  isOccupied: boolean;
  // As GET /parking/slots returns it: the allotted resident, and their active
  // vehicles' plates (joined). It used to be read as `resident`, which the
  // API never sent.
  vehicleNo?: string | null;
  assignedResident?: {
    id: string;
    name: string | null;
    flat: { block: string; number: string } | null;
  } | null;
}

interface ParkingAvailability {
  total: number;
  occupied: number;
  available: number;
}

const TYPE_COLORS: Record<string, string> = {
  CAR: 'bg-blue-100 text-blue-700',
  BIKE: 'bg-green-100 text-green-700',
  EV: 'bg-emerald-100 text-emerald-700',
  VISITOR: 'bg-purple-100 text-purple-700',
  HANDICAPPED: 'bg-amber-100 text-amber-700',
};

/**
 * Guest vehicles currently on site.
 *
 * Logging a guest previously wrote nothing anyone could see: the button posted
 * to a resident-only endpoint and there was no list. Occupancy now has a
 * lifecycle, so the gate can also mark a vehicle as departed and free the bay.
 */
function GuestParkingLog() {
  const qc = useQueryClient();
  const { data: guests = [], isLoading } = useQuery({
    queryKey: ['parking-guest-log'],
    queryFn: () =>
      api.get<
        Array<{
          id: string;
          vehiclePlate: string;
          visitorName: string | null;
          flatLabel: string | null;
          slot: { slotNumber: string } | null;
          entryAt: string;
          durationMinutes: number;
        }>
      >('/parking/admin/guest?active=true'),
    refetchInterval: 60_000,
  });

  const exitMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/parking/admin/guest/${id}/exit`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['parking-guest-log'] });
      qc.invalidateQueries({ queryKey: ['parking-slots'] });
      qc.invalidateQueries({ queryKey: ['parking-availability'] });
      toast.success('Marked as departed. The bay is free again.');
    },
    onError: (err: Error) => toast.error(err.message ?? 'Could not update the entry.'),
  });

  if (isLoading || guests.length === 0) return null;

  return (
    <div className="mb-6 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-gray-50 px-5 py-4">
        <h2 className="font-semibold text-gray-900">Guest vehicles on site</h2>
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">
          {guests.length}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              {['Vehicle', 'Visitor', 'Visiting', 'Bay', 'Parked for', ''].map((h, i) => (
                <th
                  key={i}
                  className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {guests.map((g) => (
              <tr key={g.id} className="hover:bg-gray-50">
                <td className="px-5 py-3 font-medium text-gray-900">{g.vehiclePlate}</td>
                <td className="px-5 py-3 text-gray-600">{g.visitorName ?? '—'}</td>
                <td className="px-5 py-3 text-gray-600">{g.flatLabel ?? '—'}</td>
                <td className="px-5 py-3 text-gray-600">{g.slot?.slotNumber ?? 'Unassigned'}</td>
                <td className="px-5 py-3 text-gray-500">
                  {g.durationMinutes >= 60
                    ? `${Math.floor(g.durationMinutes / 60)}h ${g.durationMinutes % 60}m`
                    : `${g.durationMinutes}m`}
                </td>
                <td className="px-5 py-3">
                  <button
                    onClick={() => exitMutation.mutate(g.id)}
                    disabled={exitMutation.isPending}
                    className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-gray-700 transition-colors hover:border-gray-300 disabled:opacity-50"
                  >
                    Mark departed
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function GuestParkingModal({ onClose }: { onClose: () => void }) {
  // Ties each label to its field, so a screen reader names it.
  const fieldId = useId();
  const qc = useQueryClient();
  const [form, setForm] = useState({ vehiclePlate: '', visitorName: '', flatLabel: '', notes: '' });
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const mutation = useMutation({
    // POST /parking/guest is @Roles(RESIDENT) and resolves a Resident profile
    // from the caller, so it 403'd for every admin — the "Log guest parking is
    // not functional" report. `/parking/admin/guest` is the gate-side endpoint.
    mutationFn: (data: typeof form) =>
      api.post<{ slotAssigned: boolean; slot: { slotNumber: string } | null }>(
        '/parking/admin/guest',
        {
          vehiclePlate: data.vehiclePlate.trim(),
          visitorName: data.visitorName.trim() || undefined,
          flatLabel: data.flatLabel.trim() || undefined,
          notes: data.notes.trim() || undefined,
        },
      ),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['parking-slots'] });
      qc.invalidateQueries({ queryKey: ['parking-availability'] });
      qc.invalidateQueries({ queryKey: ['parking-guest-log'] });
      toast.success(
        res?.slot?.slotNumber
          ? `Guest parking logged — bay ${res.slot.slotNumber}.`
          : 'Guest parking logged. No visitor bay was free, so none was assigned.',
      );
      onClose();
    },
    onError: (err: Error) => {
      setError(err.message ?? 'Failed to log guest parking');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.vehiclePlate.trim()) {
      setError('Vehicle plate is required');
      return;
    }
    setError('');
    mutation.mutate(form);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">Log Guest Parking</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor={`${fieldId}-vehicle-plate`}
              className="mb-1 block text-xs font-medium text-gray-700"
            >
              Vehicle Plate *
            </label>
            <input
              id={`${fieldId}-vehicle-plate`}
              type="text"
              placeholder="e.g. MH01AB1234"
              value={form.vehiclePlate}
              onChange={(e) =>
                setForm((f) => ({ ...f, vehiclePlate: e.target.value.toUpperCase() }))
              }
              className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary-400"
            />
          </div>
          <div>
            <label
              htmlFor={`${fieldId}-visitor-name`}
              className="mb-1 block text-xs font-medium text-gray-700"
            >
              Visitor Name
            </label>
            <input
              id={`${fieldId}-visitor-name`}
              type="text"
              placeholder="Optional"
              value={form.visitorName}
              onChange={(e) => setForm((f) => ({ ...f, visitorName: e.target.value }))}
              className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary-400"
            />
          </div>
          <div>
            <label
              htmlFor={`${fieldId}-visiting-flat`}
              className="mb-1 block text-xs font-medium text-gray-700"
            >
              Visiting flat
            </label>
            <input
              id={`${fieldId}-visiting-flat`}
              type="text"
              placeholder="e.g. A-402 (optional)"
              value={form.flatLabel}
              onChange={(e) => setForm((f) => ({ ...f, flatLabel: e.target.value }))}
              className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary-400"
            />
          </div>
          <div>
            <label
              htmlFor={`${fieldId}-notes`}
              className="mb-1 block text-xs font-medium text-gray-700"
            >
              Notes
            </label>
            <input
              id={`${fieldId}-notes`}
              type="text"
              placeholder="Optional"
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary-400"
            />
          </div>
          {error && <p className="text-xs text-red-600">{error}</p>}
          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-gray-200 py-2.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="flex-1 rounded-xl bg-primary-500 py-2.5 text-sm font-medium text-white transition-colors hover:bg-primary-600 disabled:opacity-50"
            >
              {mutation.isPending ? 'Submitting…' : 'Submit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function ParkingPage() {
  const [showGuestModal, setShowGuestModal] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'ALL' | SlotType>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | SlotStatus>('ALL');

  const {
    data: slots,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['parking-slots'],
    queryFn: () => api.get<ParkingSlot[]>('/parking/slots'),
  });

  const { data: availability } = useQuery({
    queryKey: ['parking-availability'],
    queryFn: () => api.get<ParkingAvailability>('/parking/availability'),
  });

  const slotTypes: SlotType[] = ['CAR', 'BIKE', 'EV', 'VISITOR', 'HANDICAPPED'];

  const filtered = (slots ?? []).filter((s) => {
    if (typeFilter !== 'ALL' && s.type !== typeFilter) return false;
    if (statusFilter === 'AVAILABLE' && s.isOccupied) return false;
    if (statusFilter === 'OCCUPIED' && !s.isOccupied) return false;
    return true;
  });

  return (
    <div className="p-6 lg:p-8">
      {showGuestModal && <GuestParkingModal onClose={() => setShowGuestModal(false)} />}
      <GuestParkingLog />

      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Parking</h1>
          <p className="mt-1 text-sm text-gray-500">{slots?.length ?? 0} total slots</p>
        </div>
        <button
          onClick={() => setShowGuestModal(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-primary-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-600"
        >
          <Plus className="h-4 w-4" />
          Log Guest Parking
        </button>
      </div>

      {/* Availability summary */}
      {availability && (
        <div className="mb-6 grid grid-cols-3 gap-4">
          {[
            { label: 'Total Visitor Slots', value: availability.total, color: 'text-gray-900' },
            { label: 'Occupied', value: availability.occupied, color: 'text-red-600' },
            { label: 'Available', value: availability.available, color: 'text-green-600' },
          ].map(({ label, value, color }) => (
            <div key={label} className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</p>
              <p className={cn('mt-1 text-2xl font-bold', color)}>{value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setTypeFilter('ALL')}
            className={cn(
              'rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
              typeFilter === 'ALL'
                ? 'border-primary-500 bg-primary-500 text-white'
                : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300',
            )}
          >
            All Types
          </button>
          {slotTypes.map((t) => (
            <button
              key={t}
              onClick={() => setTypeFilter(t)}
              className={cn(
                'rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                typeFilter === t
                  ? 'border-primary-500 bg-primary-500 text-white'
                  : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300',
              )}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          {(['ALL', 'AVAILABLE', 'OCCUPIED'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={cn(
                'rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                statusFilter === s
                  ? 'border-primary-500 bg-primary-500 text-white'
                  : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300',
              )}
            >
              {s === 'ALL' ? 'All Status' : s === 'AVAILABLE' ? 'Available' : 'Occupied'}
            </button>
          ))}
        </div>
      </div>

      {/* Slots table */}
      <div className="overflow-hidden overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm">
        {isLoading ? (
          <div className="py-16 text-center text-gray-400">Loading…</div>
        ) : isError ? (
          <ErrorState
            onRetry={refetch}
            message="Parking data couldn't be loaded. Your data is safe — please try again."
          />
        ) : !filtered.length ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <Car className="mb-3 h-10 w-10 text-gray-300" />
            <p className="font-medium text-gray-700">No parking slots</p>
            <p className="mt-1 text-sm text-gray-400">
              Slots matching the current filters will appear here.
            </p>
            <button
              onClick={() => {
                setTypeFilter('ALL');
                setStatusFilter('ALL');
              }}
              className="mt-4 text-sm font-medium text-primary-600 hover:text-primary-700"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                {['Slot', 'Type', 'Status', 'Vehicle', 'Assigned Resident', 'Flat', 'Action'].map(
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
              {filtered.map((slot) => (
                <tr key={slot.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm font-semibold text-gray-900">
                    {slot.slotNumber}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-1 text-xs font-medium',
                        TYPE_COLORS[slot.type] ?? 'bg-gray-100 text-gray-600',
                      )}
                    >
                      {slot.type}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-1 text-xs font-medium',
                        slot.isOccupied ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700',
                      )}
                    >
                      {slot.isOccupied ? 'Occupied' : 'Available'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">{slot.vehicleNo ?? '—'}</td>
                  <td className="px-4 py-3 text-sm text-gray-700">
                    {slot.assignedResident ? personName(slot.assignedResident) : '—'}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-500">
                    {flatLabel(slot.assignedResident?.flat)}
                  </td>
                  <td className="px-4 py-3">
                    {!slot.isOccupied && (
                      <button
                        onClick={() => setShowGuestModal(true)}
                        className="rounded-lg bg-purple-100 px-3 py-1.5 text-xs text-purple-700 transition-colors hover:bg-purple-200"
                      >
                        Guest Park
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
