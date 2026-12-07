'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Building2, Plus } from 'lucide-react';
import { useState, useId } from 'react';
import { toast } from 'sonner';

import { useConfirm } from '@marzi/ui-web';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';

type Admin = {
  id: string;
  name: string;
  phone: string;
  email?: string;
  status: string;
  role: 'ADMIN' | 'BUILDING_ADMIN';
  createdAt: string;
};

type CreateForm = {
  name: string;
  phone: string;
};

export default function AdminsPage() {
  // Ties each label to its field, so a screen reader names it.
  const fieldId = useId();
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<CreateForm>({ name: '', phone: '' });

  const {
    data: admins = [],
    isLoading,
    isError,
    refetch,
  } = useQuery<Admin[]>({
    queryKey: ['building-admins'],
    queryFn: () => api.get<Admin[]>('/admin/building-admins'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/admin/building-admins', {
        name: form.name.trim(),
        phone: form.phone.trim(),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['building-admins'] });
      toast.success('Admin created');
      setShowForm(false);
      setForm({ name: '', phone: '' });
    },
    onError: (err: Error) => toast.error(err.message ?? 'Failed to create'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/admin/building-admins/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['building-admins'] });
      toast.success('Admin removed');
    },
    onError: (err: Error) => toast.error(err.message ?? 'Failed to remove'),
  });

  const isFormValid = form.name.trim() && form.phone.trim();

  return (
    <div className="max-w-4xl p-5 lg:px-8 lg:py-6">
      {confirmDialog}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Admins</h1>
          <p className="mt-1 text-sm text-gray-500">
            Society administrators with full access across this society
          </p>
        </div>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl bg-primary-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-600"
        >
          {showForm ? (
            'Cancel'
          ) : (
            <>
              <Plus className="h-5 w-5" /> Add Admin
            </>
          )}
        </button>
      </div>

      {showForm && (
        <div className="mb-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 font-semibold text-gray-900">New Admin</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${fieldId}-name`} className="mb-1 block text-xs text-gray-500">
                Name *
              </label>
              <input
                id={`${fieldId}-name`}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200"
                placeholder="Full name"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div>
              <label htmlFor={`${fieldId}-phone`} className="mb-1 block text-xs text-gray-500">
                Phone *
              </label>
              <input
                id={`${fieldId}-phone`}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200"
                placeholder="+91XXXXXXXXXX"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              />
            </div>
          </div>
          <button
            onClick={() => createMutation.mutate()}
            disabled={!isFormValid || createMutation.isPending}
            className="mt-4 rounded-xl bg-primary-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-primary-600 disabled:opacity-50"
          >
            {createMutation.isPending ? 'Creating…' : 'Create'}
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="flex h-48 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary-500 border-t-transparent" />
        </div>
      ) : isError ? (
        <ErrorState onRetry={refetch} message="Admins couldn't be loaded. Please try again." />
      ) : admins.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-gray-200 bg-white py-16 text-center shadow-sm">
          <Building2 className="mb-3 h-10 w-10 text-gray-300" />
          <p className="text-sm font-medium text-gray-700">No admins yet</p>
          <p className="mb-4 mt-1 text-xs text-gray-400">
            Add a society administrator to grant full access
          </p>
          <button
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-primary-500 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-600"
          >
            <Plus className="h-4 w-4" />
            Add Admin
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-gray-200 bg-gray-50">
                <tr>
                  <th className="px-5 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">
                    Name
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">
                    Phone
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">
                    Added
                  </th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {admins.map((admin) => (
                  <tr key={admin.id} className="hover:bg-gray-50">
                    <td className="px-5 py-3">
                      <p className="font-medium text-gray-900">{admin.name}</p>
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-gray-600">{admin.phone}</td>
                    <td className="px-5 py-3 text-xs text-gray-500">
                      {new Date(admin.createdAt).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        onClick={async () => {
                          if (
                            await confirm({
                              title: `Remove ${admin.name} as admin?`,
                              confirmLabel: 'Remove',
                              destructive: true,
                            })
                          ) {
                            deleteMutation.mutate(admin.id);
                          }
                        }}
                        disabled={deleteMutation.isPending}
                        className="text-xs font-medium text-red-500 hover:text-red-700 disabled:opacity-50"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
