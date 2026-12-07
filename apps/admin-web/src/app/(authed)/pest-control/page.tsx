'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bug, Plus, X } from 'lucide-react';
import { useState, useId } from 'react';
import { toast } from 'sonner';

import { useConfirm } from '@marzi/ui-web';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';

type PestControlStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

const STATUS_META: Record<string, { label: string; color: string }> = {
  SCHEDULED: { label: 'Scheduled', color: 'bg-blue-100 text-blue-700' },
  IN_PROGRESS: { label: 'In Progress', color: 'bg-amber-100 text-amber-700' },
  COMPLETED: { label: 'Completed', color: 'bg-green-100 text-green-700' },
  CANCELLED: { label: 'Cancelled', color: 'bg-gray-100 text-gray-600' },
};

const FILTERS = ['ALL', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const;
type Filter = (typeof FILTERS)[number];

// Field names match the backend PestControlSchedule model
type PestControl = {
  id: string;
  type: string; // backend: type (enum)
  scheduledAt: string; // backend: scheduledAt (ISO)
  areas: string[]; // backend: areas
  notes?: string;
  status: PestControlStatus;
  createdAt: string;
};

const PEST_TYPES = ['MOSQUITO', 'COCKROACH', 'RODENT', 'TERMITE', 'GENERAL'] as const;

type CreateForm = {
  type: string;
  scheduledAt: string;
  areas: string;
  notes: string;
};

export default function PestControlPage() {
  // Ties each label to its field, so a screen reader names it.
  const fieldId = useId();
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<CreateForm>({
    type: 'GENERAL',
    scheduledAt: '',
    areas: '',
    notes: '',
  });

  const {
    data: items = [],
    isLoading,
    isError,
    refetch,
  } = useQuery<PestControl[]>({
    queryKey: ['admin-pest-control'],
    queryFn: () => api.get<PestControl[]>('/admin/pest-control'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/pest-control', {
        type: form.type,
        scheduledAt: new Date(form.scheduledAt).toISOString(),
        areas: form.areas
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        notes: form.notes.trim() || undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-pest-control'] });
      toast.success('Pest control job scheduled');
      setShowForm(false);
      setForm({ type: 'GENERAL', scheduledAt: '', areas: '', notes: '' });
    },
    onError: (err: Error) => toast.error(err.message ?? 'Failed to create'),
  });

  const completeMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/pest-control/${id}/complete`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-pest-control'] });
      toast.success('Marked as completed');
    },
    onError: (err: Error) => toast.error(err.message ?? 'Failed'),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/pest-control/${id}/cancel`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-pest-control'] });
      toast.success('Job cancelled');
    },
    onError: (err: Error) => toast.error(err.message ?? 'Failed'),
  });

  const filtered = filter === 'ALL' ? items : items.filter((i) => i.status === filter);
  const isFormValid = form.type && form.scheduledAt && form.areas.trim();

  return (
    <div className="p-6 lg:p-8">
      {confirmDialog}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Pest Control</h1>
          <p className="mt-1 text-sm text-gray-500">Schedule and manage pest control jobs</p>
        </div>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl bg-primary-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-600"
        >
          {showForm ? <X className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
          {showForm ? 'Cancel' : 'Schedule Job'}
        </button>
      </div>

      {showForm && (
        <div className="mb-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 font-semibold text-gray-900">New Pest Control Job</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${fieldId}-pest-type`} className="mb-1 block text-xs text-gray-500">
                Pest Type *
              </label>
              <select
                id={`${fieldId}-pest-type`}
                className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-300"
                value={form.type}
                onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
              >
                {PEST_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t.charAt(0) + t.slice(1).toLowerCase()}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor={`${fieldId}-scheduled-date`}
                className="mb-1 block text-xs text-gray-500"
              >
                Scheduled Date *
              </label>
              <input
                id={`${fieldId}-scheduled-date`}
                type="datetime-local"
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-300"
                value={form.scheduledAt}
                onChange={(e) => setForm((f) => ({ ...f, scheduledAt: e.target.value }))}
              />
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor={`${fieldId}-target-areas-comma-separated`}
                className="mb-1 block text-xs text-gray-500"
              >
                Target Areas * (comma-separated)
              </label>
              <input
                id={`${fieldId}-target-areas-comma-separated`}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-300"
                placeholder="e.g. Kitchen, Basement, Garden"
                value={form.areas}
                onChange={(e) => setForm((f) => ({ ...f, areas: e.target.value }))}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor={`${fieldId}-notes`} className="mb-1 block text-xs text-gray-500">
                Notes
              </label>
              <textarea
                id={`${fieldId}-notes`}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-300"
                rows={2}
                placeholder="Additional instructions..."
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              />
            </div>
          </div>
          <button
            onClick={() => createMutation.mutate()}
            disabled={!isFormValid || createMutation.isPending}
            className="mt-4 rounded-xl bg-primary-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-primary-600 disabled:opacity-50"
          >
            {createMutation.isPending ? 'Scheduling…' : 'Schedule'}
          </button>
        </div>
      )}

      <div className="mb-6 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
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
            {f === 'ALL' ? 'All' : (STATUS_META[f]?.label ?? f)}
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
          message="Pest control jobs couldn't be loaded. Your data is safe — please try again."
        />
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-gray-200 bg-white py-16 text-center shadow-sm">
          <Bug className="mx-auto mb-3 h-10 w-10 text-gray-300" />
          <p className="font-medium text-gray-700">No pest control jobs yet</p>
          <p className="mb-4 mt-1 text-sm text-gray-400">Schedule the first job to get started.</p>
          <button
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-primary-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-600"
          >
            <Plus className="h-5 w-5" />
            Schedule Job
          </button>
        </div>
      ) : (
        <div className="grid gap-4">
          {filtered.map((item) => {
            const meta = STATUS_META[item.status] ?? STATUS_META.SCHEDULED;
            return (
              <div
                key={item.id}
                className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm"
              >
                <div className="mb-3 flex items-start justify-between gap-4">
                  <div>
                    <p className="font-semibold text-gray-900">
                      {item.type.charAt(0) + item.type.slice(1).toLowerCase()}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-400">
                      {new Date(item.scheduledAt).toLocaleString('en-IN', {
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                  <span
                    className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', meta.color)}
                  >
                    {meta.label}
                  </span>
                </div>
                {item.areas?.length > 0 && (
                  <div className="mb-3 flex flex-wrap gap-1.5">
                    {item.areas.map((area) => (
                      <span
                        key={area}
                        className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600"
                      >
                        {area}
                      </span>
                    ))}
                  </div>
                )}
                {item.notes && <p className="mb-3 text-sm italic text-gray-500">{item.notes}</p>}
                {(item.status === 'SCHEDULED' || item.status === 'IN_PROGRESS') && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => completeMutation.mutate(item.id)}
                      disabled={completeMutation.isPending}
                      className="flex-1 rounded-xl bg-green-500 py-2 text-sm font-semibold text-white transition hover:bg-green-600 disabled:opacity-50"
                    >
                      {completeMutation.isPending ? 'Completing…' : 'Mark Complete'}
                    </button>
                    <button
                      onClick={async () => {
                        if (
                          await confirm({
                            title: 'Cancel this pest control job?',
                            confirmLabel: 'Cancel job',
                            cancelLabel: 'Keep it',
                            destructive: true,
                          })
                        )
                          cancelMutation.mutate(item.id);
                      }}
                      disabled={cancelMutation.isPending}
                      className="flex-1 rounded-xl border border-red-300 bg-white py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                    >
                      {cancelMutation.isPending ? 'Cancelling…' : 'Cancel'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
