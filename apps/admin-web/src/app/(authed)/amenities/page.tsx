'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Dumbbell, Plus, X } from 'lucide-react';
import { useState, useId } from 'react';
import { toast } from 'sonner';

import { useConfirm } from '@marzi/ui-web';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { plural } from '@/lib/display';

/**
 * As GET /admin/amenities returns it. The page was written against a
 * different model (category, hourly price, AVAILABLE/UNAVAILABLE status) and
 * posted to /amenities, which does not exist: creating or toggling an amenity
 * never worked.
 */
type Amenity = {
  id: string;
  name: string;
  description?: string | null;
  capacity: number;
  isActive: boolean;
  openTime?: string;
  closeTime?: string;
  slotDurationMin?: number;
  pricePerSlot?: number;
};

const EMPTY_FORM = {
  name: '',
  description: '',
  openTime: '06:00',
  closeTime: '22:00',
  slotDurationMin: 60,
  capacity: 10,
  pricePerSlot: 0,
};

export default function AmenitiesPage() {
  // Ties each label to its field, so a screen reader names it.
  const fieldId = useId();
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const {
    data: amenities,
    isLoading,
    isError,
    refetch,
  } = useQuery<Amenity[]>({
    queryKey: ['admin-amenities'],
    queryFn: () => api.get<Amenity[]>('/admin/amenities'),
  });

  const createMutation = useMutation({
    mutationFn: (body: typeof form) =>
      api.post('/admin/amenities', {
        ...body,
        name: body.name.trim(),
        description: body.description.trim() || undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-amenities'] });
      setShowForm(false);
      setForm(EMPTY_FORM);
      toast.success('Done! The change has been saved.');
    },
    onError: (err: Error) => {
      toast.error(err?.message ?? 'Something went wrong. Please try again.');
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      api.patch(`/admin/amenities/${id}`, { isActive }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-amenities'] });
      toast.success('Done! The change has been saved.');
    },
    onError: (err: Error) => {
      toast.error(err?.message ?? 'Something went wrong. Please try again.');
    },
  });

  return (
    <div className="p-6 lg:p-8">
      {confirmDialog}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Amenities</h1>
          <p className="mt-1 text-sm text-gray-500">
            {plural(amenities?.length ?? 0, 'amenity', 'amenities')} configured
          </p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="inline-flex items-center gap-2 rounded-lg bg-primary-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-600"
        >
          {showForm ? (
            <>
              <X className="h-4 w-4" />
              Cancel
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" />
              Add Amenity
            </>
          )}
        </button>
      </div>

      {showForm && (
        <div className="mb-6 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
          <h2 className="mb-4 font-semibold text-gray-900">New Amenity</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                htmlFor={`${fieldId}-name`}
                className="mb-1 block text-xs font-medium text-gray-500"
              >
                Name
              </label>
              <input
                id={`${fieldId}-name`}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Swimming Pool"
                className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
              />
            </div>
            <div>
              <label
                htmlFor={`${fieldId}-booking-slot-minutes`}
                className="mb-1 block text-xs font-medium text-gray-500"
              >
                Booking slot (minutes)
              </label>
              <input
                id={`${fieldId}-booking-slot-minutes`}
                type="number"
                min={5}
                max={720}
                value={form.slotDurationMin}
                onChange={(e) => setForm({ ...form, slotDurationMin: Number(e.target.value) })}
                className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
              />
            </div>
            <div className="col-span-2">
              <label
                htmlFor={`${fieldId}-description`}
                className="mb-1 block text-xs font-medium text-gray-500"
              >
                Description
              </label>
              <textarea
                id={`${fieldId}-description`}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full resize-none rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
                rows={2}
              />
            </div>
            <div>
              <label
                htmlFor={`${fieldId}-opens-at`}
                className="mb-1 block text-xs font-medium text-gray-500"
              >
                Opens at
              </label>
              <input
                id={`${fieldId}-opens-at`}
                type="time"
                value={form.openTime}
                onChange={(e) => setForm({ ...form, openTime: e.target.value })}
                className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
              />
            </div>
            <div>
              <label
                htmlFor={`${fieldId}-closes-at`}
                className="mb-1 block text-xs font-medium text-gray-500"
              >
                Closes at
              </label>
              <input
                id={`${fieldId}-closes-at`}
                type="time"
                value={form.closeTime}
                onChange={(e) => setForm({ ...form, closeTime: e.target.value })}
                className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
              />
            </div>
            <div>
              <label
                htmlFor={`${fieldId}-max-capacity`}
                className="mb-1 block text-xs font-medium text-gray-500"
              >
                Max Capacity
              </label>
              <input
                id={`${fieldId}-max-capacity`}
                type="number"
                min={0}
                value={form.capacity}
                onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })}
                className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
              />
            </div>
            <div>
              <label
                htmlFor={`${fieldId}-price-per-slot`}
                className="mb-1 block text-xs font-medium text-gray-500"
              >
                Price per slot (₹)
              </label>
              <input
                id={`${fieldId}-price-per-slot`}
                type="number"
                min={0}
                value={form.pricePerSlot}
                onChange={(e) => setForm({ ...form, pricePerSlot: Number(e.target.value) })}
                className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800"
            >
              Cancel
            </button>
            <button
              onClick={() => createMutation.mutate(form)}
              disabled={createMutation.isPending || !form.name.trim()}
              className="rounded-lg bg-primary-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-600 disabled:opacity-50"
            >
              {createMutation.isPending ? 'Creating…' : 'Create Amenity'}
            </button>
          </div>
        </div>
      )}

      <div className="overflow-hidden overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm">
        <table className="w-full">
          <thead>
            <tr className="border-b border-gray-100">
              <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500">Name</th>
              <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500">Hours</th>
              <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500">Capacity</th>
              <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500">
                Price / slot
              </th>
              <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500">Status</th>
              <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500">Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={6} className="px-6 py-12 text-center text-sm text-gray-400">
                  Loading…
                </td>
              </tr>
            ) : isError ? (
              <tr>
                <td colSpan={6} className="px-6 py-12">
                  <ErrorState
                    onRetry={refetch}
                    message="Amenities couldn't be loaded. Your data is safe — please try again."
                  />
                </td>
              </tr>
            ) : !amenities?.length ? (
              <tr>
                <td colSpan={6} className="px-6 py-12">
                  <div className="flex flex-col items-center justify-center text-center">
                    <Dumbbell className="mb-3 h-10 w-10 text-gray-300" />
                    <p className="font-medium text-gray-700">No amenities yet</p>
                    <p className="mb-4 mt-1 text-sm text-gray-400">
                      Add the gym, pool, clubhouse and more so residents can book them.
                    </p>
                    <button
                      onClick={() => setShowForm(true)}
                      className="inline-flex items-center gap-2 rounded-lg bg-primary-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-600"
                    >
                      <Plus className="h-4 w-4" />
                      Add Amenity
                    </button>
                  </div>
                </td>
              </tr>
            ) : (
              amenities.map((amenity) => (
                <tr
                  key={amenity.id}
                  className="border-b border-gray-50 transition-colors hover:bg-gray-50/50"
                >
                  <td className="px-6 py-4">
                    <div className="text-sm font-medium text-gray-900">{amenity.name}</div>
                    {amenity.description && (
                      <div className="mt-0.5 line-clamp-1 text-xs text-gray-400">
                        {amenity.description}
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600">
                    {amenity.openTime && amenity.closeTime
                      ? `${amenity.openTime}–${amenity.closeTime}`
                      : '—'}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600">{amenity.capacity}</td>
                  <td className="px-6 py-4 text-sm text-gray-600">
                    {Number(amenity.pricePerSlot ?? 0) > 0 ? `₹${amenity.pricePerSlot}` : 'Free'}
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${amenity.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}
                    >
                      {amenity.isActive ? 'Available' : 'Unavailable'}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <button
                      onClick={async () => {
                        const next = !amenity.isActive;
                        if (
                          !next &&
                          !(await confirm({
                            title: `Disable ${amenity.name}?`,
                            body: 'Residents won’t be able to book it until you turn it back on.',
                            confirmLabel: 'Disable',
                            destructive: true,
                          }))
                        )
                          return;
                        toggleMutation.mutate({ id: amenity.id, isActive: next });
                      }}
                      disabled={toggleMutation.isPending}
                      className="text-xs font-medium text-primary-600 hover:text-primary-800 disabled:opacity-50"
                    >
                      {amenity.isActive ? 'Disable' : 'Enable'}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
