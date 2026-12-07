'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Stethoscope } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';

import { useConfirm } from '@marzi/ui-web';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';

interface Doctor {
  id: string;
  name: string;
  designation: string;
  specialty?: string;
  qualifications?: string;
  availableDays: string[];
  appointmentCount?: number;
  isAvailable: boolean;
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const defaultForm = {
  name: '',
  designation: '',
  specialty: '',
  qualifications: '',
  availableDays: [] as string[],
};

export default function DoctorsPage() {
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Doctor | null>(null);
  const [form, setForm] = useState(defaultForm);

  const {
    data: doctors,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['medical-staff'],
    queryFn: () => api.get<Doctor[]>('/medical/staff'),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: form.name.trim(),
        designation: form.designation.trim(),
        specialty: form.specialty.trim(),
        qualifications: form.qualifications.trim(),
        availableDays: form.availableDays,
      };
      return editing
        ? api.patch(`/medical/admin/medical/staff/${editing.id}`, payload)
        : api.post('/medical/admin/medical/staff', payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['medical-staff'] });
      setShowModal(false);
      setEditing(null);
      setForm(defaultForm);
      toast.success(editing ? 'Doctor updated' : 'Doctor added');
    },
    onError: (err: Error) => toast.error(err.message ?? 'Save failed'),
  });

  const deactivateMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/medical/admin/medical/staff/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['medical-staff'] });
      toast.success('Doctor deactivated');
    },
    onError: (err: Error) => toast.error(err.message ?? 'Failed to deactivate'),
  });

  function openAdd() {
    setEditing(null);
    setForm(defaultForm);
    setShowModal(true);
  }

  function openEdit(doc: Doctor) {
    setEditing(doc);
    setForm({
      name: doc.name,
      designation: doc.designation,
      specialty: doc.specialty ?? '',
      qualifications: doc.qualifications ?? '',
      availableDays: doc.availableDays,
    });
    setShowModal(true);
  }

  function toggleDay(day: string) {
    setForm((f) => ({
      ...f,
      availableDays: f.availableDays.includes(day)
        ? f.availableDays.filter((d) => d !== day)
        : [...f.availableDays, day],
    }));
  }

  return (
    <div className="p-6 lg:p-8">
      {confirmDialog}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Doctors</h1>
          <p className="mt-1 text-sm text-gray-500">{doctors?.length ?? 0} on panel</p>
        </div>
        <button
          onClick={openAdd}
          className="inline-flex items-center gap-2 rounded-xl bg-primary-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-600"
        >
          <Plus className="h-5 w-5" />
          Add Doctor
        </button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm">
        {isLoading ? (
          <div className="py-16 text-center text-gray-400">Loading…</div>
        ) : isError ? (
          <ErrorState
            onRetry={refetch}
            message="Doctors couldn't be loaded. Your data is safe — please try again."
          />
        ) : !doctors?.length ? (
          <div className="py-16 text-center">
            <Stethoscope className="mx-auto mb-3 h-10 w-10 text-gray-300" />
            <p className="font-medium text-gray-700">No doctors yet</p>
            <p className="mb-4 mt-1 text-sm text-gray-400">Add the first doctor to your panel.</p>
            <button
              onClick={openAdd}
              className="inline-flex items-center gap-2 rounded-xl bg-primary-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-600"
            >
              <Plus className="h-5 w-5" />
              Add Doctor
            </button>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100">
                {['Name', 'Specialty', "Today's Schedule", 'Appointments', 'Status', 'Actions'].map(
                  (h) => (
                    <th
                      key={h}
                      className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500"
                    >
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {doctors.map((doc) => {
                const today = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][
                  new Date().getDay()
                ];
                const isToday = doc.availableDays.includes(today);
                return (
                  <tr key={doc.id} className="hover:bg-gray-50">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-100">
                          <span className="text-xs font-semibold text-primary-600">
                            {doc.name
                              .split(' ')
                              .map((n) => n[0])
                              .join('')
                              .slice(0, 2)
                              .toUpperCase()}
                          </span>
                        </div>
                        <div>
                          <p className="font-medium text-gray-900">{doc.name}</p>
                          <p className="text-xs text-gray-500">{doc.designation}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-gray-600">{doc.specialty || doc.designation}</td>
                    <td className="px-5 py-3">
                      <span
                        className={cn(
                          'rounded-full px-2.5 py-1 text-xs font-medium',
                          isToday ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500',
                        )}
                      >
                        {isToday ? 'Available today' : 'Not today'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-gray-700">{doc.appointmentCount ?? 0}</td>
                    <td className="px-5 py-3">
                      <span
                        className={cn(
                          'rounded-full px-2.5 py-1 text-xs font-medium',
                          doc.isAvailable
                            ? 'bg-green-100 text-green-700'
                            : 'bg-red-100 text-red-600',
                        )}
                      >
                        {doc.isAvailable ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="flex gap-2 px-5 py-3">
                      <Link
                        href={`/medical/doctors/${doc.id}`}
                        className="rounded-lg border border-gray-200 px-3 py-1 text-xs text-gray-600 hover:bg-gray-100"
                      >
                        View
                      </Link>
                      <button
                        onClick={() => openEdit(doc)}
                        className="rounded-lg border border-gray-200 px-3 py-1 text-xs text-gray-600 hover:bg-gray-100"
                      >
                        Edit
                      </button>
                      <button
                        onClick={async () => {
                          if (
                            await confirm({
                              title: 'Deactivate this doctor?',
                              confirmLabel: 'Deactivate',
                              destructive: true,
                            })
                          )
                            deactivateMutation.mutate(doc.id);
                        }}
                        disabled={deactivateMutation.isPending}
                        className="rounded-lg border border-red-200 px-3 py-1 text-xs text-red-500 hover:bg-red-50 disabled:opacity-40"
                      >
                        Deactivate
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="mx-4 w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="mb-4 font-semibold text-gray-900">
              {editing ? 'Edit Doctor' : 'Add Doctor'}
            </h2>
            <div className="space-y-3">
              <input
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none"
                placeholder="Full Name *"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
              <input
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none"
                placeholder="Designation *"
                value={form.designation}
                onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))}
              />
              <input
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none"
                placeholder="Specialty"
                value={form.specialty}
                onChange={(e) => setForm((f) => ({ ...f, specialty: e.target.value }))}
              />
              <input
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none"
                placeholder="Qualifications"
                value={form.qualifications}
                onChange={(e) => setForm((f) => ({ ...f, qualifications: e.target.value }))}
              />
              <div>
                <p className="mb-2 text-xs text-gray-500">Available Days</p>
                <div className="flex flex-wrap gap-2">
                  {DAYS.map((day) => (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(day)}
                      className={cn(
                        'rounded-lg border px-3 py-1 text-sm font-medium transition-colors',
                        form.availableDays.includes(day)
                          ? 'border-primary-500 bg-primary-500 text-white'
                          : 'border-gray-200 text-gray-600 hover:bg-gray-50',
                      )}
                    >
                      {day}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-5 flex gap-3">
              <button
                onClick={() => saveMutation.mutate()}
                disabled={!form.name || !form.designation || saveMutation.isPending}
                className="flex-1 rounded-xl bg-primary-500 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
              >
                {saveMutation.isPending ? 'Saving…' : 'Save'}
              </button>
              <button
                onClick={() => {
                  setShowModal(false);
                  setEditing(null);
                  setForm(defaultForm);
                }}
                className="flex-1 rounded-xl border border-gray-200 py-2.5 text-sm font-medium text-gray-600"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
