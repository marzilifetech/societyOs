'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

import { Card } from '@/components/primitives';
import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

type SocietyDetail = {
  id: string;
  name: string;
  address: string;
  city: string;
  pincode: string;
  showInDirectory: boolean;
  archivedAt: string | null;
  stats: { flats: number; users: number; staff: number; activeResidents: number };
};

export default function SocietyDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const qc = useQueryClient();
  const { user } = useAuthStore();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    name: '',
    address: '',
    city: '',
    pincode: '',
    showInDirectory: false,
  });

  // Hooks must run unconditionally — gate the render, not the hooks. Also
  // disable the query for non-super-admins so they don't trip the backend's
  // SUPER_ADMIN-only role guard and surface a confusing 403 toast.
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['society-detail', id],
    queryFn: () => api.get<SocietyDetail>(`/admin/societies/${id}`),
    enabled: isSuperAdmin,
  });

  const updateMutation = useMutation({
    mutationFn: () => api.patch(`/admin/societies/${id}`, form),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['society-detail', id] });
      qc.invalidateQueries({ queryKey: ['admin-societies'] });
      setEditing(false);
      toast.success('Society updated');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const startEdit = () => {
    if (!data) return;
    setForm({
      name: data.name,
      address: data.address,
      city: data.city,
      pincode: data.pincode,
      showInDirectory: data.showInDirectory,
    });
    setEditing(true);
  };

  if (!isSuperAdmin) {
    return (
      <div className="p-8">
        <Card>
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-[15px] font-semibold text-gray-950">Restricted</h2>
              <p className="mt-0.5 text-[13px] text-gray-500">
                Society management is a platform-level operation. Sign in as a super-admin to manage
                societies.
              </p>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  if (isLoading) return <div className="p-8 text-gray-500">Loading…</div>;
  if (isError || !data) return <ErrorState onRetry={() => refetch()} />;

  return (
    <div className="max-w-3xl p-5 lg:px-8 lg:py-6">
      <Link
        href="/societies"
        className="mb-4 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800"
      >
        <ArrowLeft className="h-4 w-4" /> Societies
      </Link>

      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{data.name}</h1>
          <p className="text-sm text-gray-500">
            {data.city} · {data.pincode}
          </p>
        </div>
        {!editing && (
          <button onClick={startEdit} className="text-sm font-medium text-primary-600">
            Edit
          </button>
        )}
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['Flats', data.stats.flats],
          ['Residents', data.stats.activeResidents],
          ['Staff', data.stats.staff],
          ['Users', data.stats.users],
        ].map(([label, value]) => (
          <div
            key={label as string}
            className="rounded-xl border border-gray-200 bg-white p-4 text-center"
          >
            <p className="text-2xl font-bold text-gray-900">{value as number}</p>
            <p className="text-xs text-gray-500">{label as string}</p>
          </div>
        ))}
      </div>

      {editing ? (
        <div className="space-y-3 rounded-2xl border border-gray-200 bg-white p-5">
          {(['name', 'address', 'city', 'pincode'] as const).map((f) => (
            <div key={f}>
              <label className="text-xs capitalize text-gray-500">{f}</label>
              <input
                className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                value={form[f]}
                onChange={(e) => setForm((p) => ({ ...p, [f]: e.target.value }))}
              />
            </div>
          ))}
          <label className="inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.showInDirectory}
              onChange={(e) => setForm((p) => ({ ...p, showInDirectory: e.target.checked }))}
            />
            Show in directory
          </label>
          <div className="flex gap-2 pt-2">
            <button
              onClick={() => updateMutation.mutate()}
              className="rounded-xl bg-primary-500 px-4 py-2 text-sm text-white"
            >
              Save
            </button>
            <button onClick={() => setEditing(false)} className="px-4 py-2 text-sm text-gray-500">
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2 rounded-2xl border border-gray-200 bg-white p-5 text-sm">
          <p>
            <span className="text-gray-500">Address:</span> {data.address}
          </p>
          <p>
            <span className="text-gray-500">Directory:</span>{' '}
            {data.showInDirectory ? 'Visible' : 'Hidden'}
          </p>
          <p>
            <span className="text-gray-500">Status:</span> {data.archivedAt ? 'Archived' : 'Active'}
          </p>
        </div>
      )}
    </div>
  );
}
